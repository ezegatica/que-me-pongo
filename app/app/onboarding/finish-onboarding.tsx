'use client';
import { useRouter } from 'next/navigation';
import React, { type JSX } from 'react';
import FormButton from '../../(components)/form-button';
import { Toast } from '../../(components)/toast';
import { finishOnboardingApi } from './actions';

export default function FinishOnboarding(): JSX.Element {
  const router = useRouter();
  const finishOnboarding = async () => {
    await finishOnboardingApi();
    Toast.fire({
      title: 'Todo listo!',
      text: 'Puedes usar la aplicación',
      icon: 'success'
    });
    router.push('/app');
    router.refresh();
  };
  return (
    <form action={finishOnboarding}>
      <FormButton variant="primary" type="submit">
        Terminar configuración de cuenta
      </FormButton>
    </form>
  );
}
