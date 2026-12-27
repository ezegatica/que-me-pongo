'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';
import { assertWritable } from '@/lib/edge-config';
import { MAX_PROFILES_PER_USER } from '@/lib/recommendation';
import { isPositiveInt } from '@/lib/security';

const SAFE_ICON_RE = /^[a-z0-9-]{1,32}$/;

type ActionResult<T = undefined> = T extends undefined
  ? { ok: true } | { ok: false; error: string }
  : { ok: true; data: T } | { ok: false; error: string };

export async function switchActiveProfile(
  profileId: number
): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(profileId)) {
      return { ok: false, error: 'Perfil inválido' };
    }

    const { user } = await getUser();
    const profile = await prisma.profile.findFirst({
      where: { id: profileId, userId: user.id }
    });
    if (!profile) {
      return { ok: false, error: 'Perfil no encontrado' };
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { activeProfileId: profile.id }
    });
    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('switchActiveProfile error', err);
    return { ok: false, error: 'No se pudo cambiar el perfil' };
  }
}

export async function createProfile(input: {
  name: string;
  icon: string;
  activate?: boolean;
}): Promise<ActionResult<{ id: number; name: string; icon: string }>> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    const { user } = await getUser();
    const trimmed = typeof input?.name === 'string' ? input.name.trim() : '';
    if (trimmed.length < 2 || trimmed.length > 60) {
      return {
        ok: false,
        error: 'El nombre debe tener entre 2 y 60 caracteres'
      };
    }

    const count = await prisma.profile.count({ where: { userId: user.id } });
    if (count >= MAX_PROFILES_PER_USER) {
      return {
        ok: false,
        error: `Solo podés tener hasta ${MAX_PROFILES_PER_USER} perfiles por cuenta`
      };
    }

    const created = await prisma.profile.create({
      data: {
        userId: user.id,
        name: trimmed,
        icon:
          typeof input.icon === 'string' && SAFE_ICON_RE.test(input.icon)
            ? input.icon
            : 'shirt',
        isDefault: false
      }
    });

    if (input.activate) {
      await prisma.user.update({
        where: { id: user.id },
        data: { activeProfileId: created.id }
      });
    }

    revalidatePath('/app', 'layout');
    return {
      ok: true,
      data: { id: created.id, name: created.name, icon: created.icon }
    };
  } catch (err) {
    console.error('createProfile error', err);
    return { ok: false, error: 'No se pudo crear el perfil' };
  }
}

export async function renameProfile(
  profileId: number,
  name: string,
  icon?: string
): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(profileId)) {
      return { ok: false, error: 'Perfil inválido' };
    }

    const { user } = await getUser();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      return {
        ok: false,
        error: 'El nombre debe tener entre 2 y 60 caracteres'
      };
    }

    const profile = await prisma.profile.findFirst({
      where: { id: profileId, userId: user.id }
    });
    if (!profile) {
      return { ok: false, error: 'Perfil no encontrado' };
    }

    const safeIcon =
      typeof icon === 'string' && SAFE_ICON_RE.test(icon) ? icon : undefined;

    await prisma.profile.update({
      where: { id: profile.id },
      data: {
        name: trimmed,
        ...(safeIcon ? { icon: safeIcon } : {})
      }
    });

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('renameProfile error', err);
    return { ok: false, error: 'No se pudo renombrar el perfil' };
  }
}

export async function deleteProfile(profileId: number): Promise<ActionResult> {
  try {
    const writable = await assertWritable();
    if (!writable.ok) return writable;

    if (!isPositiveInt(profileId)) {
      return { ok: false, error: 'Perfil inválido' };
    }

    const { user, profiles } = await getUser();
    const target = profiles.find(p => p.id === profileId);
    if (!target) {
      return { ok: false, error: 'Perfil no encontrado' };
    }
    if (target.isDefault) {
      return { ok: false, error: 'No podés eliminar tu perfil principal' };
    }

    const defaultProfile = profiles.find(p => p.isDefault);
    await prisma.$transaction(async tx => {
      if (defaultProfile) {
        await tx.report.updateMany({
          where: { userId: user.id, profileId: target.id },
          data: { profileId: defaultProfile.id }
        });
      }
      if (user.activeProfileId === target.id && defaultProfile) {
        await tx.user.update({
          where: { id: user.id },
          data: { activeProfileId: defaultProfile.id }
        });
      }
      await tx.profile.delete({ where: { id: target.id } });
    });

    revalidatePath('/app', 'layout');
    return { ok: true };
  } catch (err) {
    console.error('deleteProfile error', err);
    return { ok: false, error: 'No se pudo eliminar el perfil' };
  }
}
