'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/app/db';
import { getUser } from '@/app/utils';
import { MAX_PROFILES_PER_USER } from '@/lib/recommendation';

export async function switchActiveProfile(profileId: number): Promise<void> {
  const { user } = await getUser();
  const profile = await prisma.profile.findFirst({
    where: { id: profileId, userId: user.id }
  });
  if (!profile) {
    throw new Error('Perfil no encontrado');
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { activeProfileId: profile.id }
  });
  revalidatePath('/app', 'layout');
}

export async function createProfile(input: {
  name: string;
  icon: string;
  activate?: boolean;
}): Promise<{ id: number; name: string; icon: string }> {
  const { user } = await getUser();
  const trimmed = input.name.trim();
  if (trimmed.length < 2 || trimmed.length > 60) {
    throw new Error('El nombre debe tener entre 2 y 60 caracteres');
  }

  const count = await prisma.profile.count({
    where: { userId: user.id }
  });
  if (count >= MAX_PROFILES_PER_USER) {
    throw new Error(
      `Solo podés tener hasta ${MAX_PROFILES_PER_USER} perfiles por cuenta`
    );
  }

  const created = await prisma.profile.create({
    data: {
      userId: user.id,
      name: trimmed,
      icon: input.icon || 'shirt',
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
  return { id: created.id, name: created.name, icon: created.icon };
}

export async function renameProfile(
  profileId: number,
  name: string,
  icon?: string
): Promise<void> {
  const { user } = await getUser();
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 60) {
    throw new Error('El nombre debe tener entre 2 y 60 caracteres');
  }

  const profile = await prisma.profile.findFirst({
    where: { id: profileId, userId: user.id }
  });
  if (!profile) {
    throw new Error('Perfil no encontrado');
  }

  await prisma.profile.update({
    where: { id: profile.id },
    data: {
      name: trimmed,
      ...(icon ? { icon } : {})
    }
  });

  revalidatePath('/app', 'layout');
}

export async function deleteProfile(profileId: number): Promise<void> {
  const { user, profiles } = await getUser();
  const target = profiles.find(p => p.id === profileId);
  if (!target) {
    throw new Error('Perfil no encontrado');
  }
  if (target.isDefault) {
    throw new Error('No podés eliminar tu perfil principal');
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
}
