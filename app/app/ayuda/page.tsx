import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import React, { type JSX } from 'react';
import { Content, Header, Title } from '@components/headers';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';

const faqs = [
  {
    title: '¿Cómo funciona la recomendación?',
    href: '/app',
    description:
      'El algoritmo compara la sensación térmica actual (y viento/humedad) contra tus registros pasados dándole más peso a los más recientes y a los que marcaste como "Justo".'
  },
  {
    title: '¿Para qué sirven los perfiles?',
    href: '/app/settings#perfiles',
    description:
      'Podés tener hasta 5 perfiles (por ejemplo: Día a día, Gym, Salida o Playa). Si un perfil nuevo todavía tiene pocos datos, usa temporalmente tu perfil principal.'
  },
  {
    title: '¿Cómo funciona el feedback rápido?',
    href: '/app',
    description:
      'Al día siguiente de registrar tu ropa te preguntamos si tuviste frío, calor o estuviste justo. Eso calibra tus futuras sugerencias automáticamente.'
  },
  {
    title: '¿Cómo funciona "Mis viajes"?',
    href: '/app/viajes',
    description:
      'Guardá tus viajes futuros con ciudad y fechas. Dentro de los 16 días previos ves el pronóstico real y la valija sugerida; antes de eso usamos datos históricos del año pasado.'
  },
  {
    title: '¿Cómo comparo mi perfil térmico?',
    href: '/app/respuestas',
    description:
      'En Mis respuestas → Mi perfil térmico podés ver en qué temperatura promedio usás cada prenda comparado con el promedio anónimo de todos los usuarios.'
  },
  {
    title: 'Registré las prendas equivocadas',
    href: '/app/respuestas',
    description:
      'Entrá a Mis respuestas y tocá Editar o Eliminar en la tarjeta correspondiente.'
  },
  {
    title: 'Quiero cambiar mi ciudad actual',
    href: '/app/settings#ubicacion',
    description:
      'Desde Configuración → Ubicación podés buscar cualquier ciudad o usar tu ubicación actual.'
  },
  {
    title: '¿Cómo conecto ¿Qué me pongo? con un asistente IA (MCP)?',
    href: '/app/settings#api',
    description:
      'Generá tu API key en Configuración → Atajos, API personal y MCP y pegá la configuración en Claude, Cursor o Antigravity. Podés consultar qué ponerte, pronóstico, salidas y viajes, y también registrar outfits o responder feedback (con límites anti-duplicado).'
  },
  {
    title: '¿Cómo instalo la app en el celular?',
    href: '/instalacion.mp4',
    description:
      'Seguí el video instructivo o tocá "Instalar ¿Qué me pongo?" desde el menú de tu navegador.'
  }
];

export default function AyudaPage(): JSX.Element {
  return (
    <div>
      <Header>
        <Title>Ayuda · Preguntas frecuentes</Title>
      </Header>
      <Content>
        <div className="mx-auto grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2">
          {faqs.map(item => (
            <Link key={item.title} href={item.href} className="group block">
              <Card className="h-full transition-colors group-hover:border-indigo-500/40 group-hover:bg-card/90">
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-sm leading-snug">
                      {item.title}
                    </CardTitle>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-indigo-300" />
                  </div>
                  <CardDescription className="text-xs leading-relaxed">
                    {item.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </Content>
    </div>
  );
}
