import { addDaysIso } from '@/app/lib/poll-selection';
import { cardOf } from '../catalogue';
import { button, click, css, look, type Mission, type StepContext, type Target } from '../steps';
import { eventOf, nextRideId } from '../world';

const longDay = (iso: string): string =>
  new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
const sheet: Target = { among: '[role="dialog"][aria-modal="true"] button', name: 'Fermer la fiche de la sortie' };
const saturday = (c: StepContext): string => `Blanmont, ${longDay(c.world.saturday)}`;
const agenda = (c: StepContext): boolean => c.left.some((o) => /webcal|calendar\.google|outlook/.test(o.href));

export const calendrier: Mission = {
  ...cardOf('calendrier')!,
  start: '/calendrier',
  intro: 'Vous roulez samedi. Avec qui, à quelle heure, sur quelle route ? Une seule fiche répond à tout.',
  steps: [
    {
      id: 'ouvrir',
      title: 'Ouvrez la sortie de samedi',
      text: (c) => `Cliquez sur la sortie du **${longDay(c.world.saturday)}**.`,
      at: '/calendrier',
      actions: [click(css('main button[aria-haspopup="dialog"]', saturday), (c) => c.sees(sheet))],
      done: (c) => c.sees({ among: '[role="dialog"][aria-modal="true"]', name: longDay(c.world.saturday) }),
    },
    {
      id: 'lire',
      title: 'Lisez la fiche',
      text: (c) =>
        `Départ à ${eventOf(c.world, nextRideId(c.world))?.departure}, la distance, les consignes et la météo prévue. Plus bas, **Peloton au Départ** donne le nom des inscrits.`,
      why: 'Si l’heure ou le parcours change, c’est ici que le club l’écrit en premier.',
      at: (c) => `/calendrier?event=${nextRideId(c.world)}`,
      actions: [look({ among: '[role="dialog"][aria-modal="true"] :is(h2, h3, h4)', name: 'Peloton au Départ' })],
    },
    {
      id: 'gpx',
      title: 'Chargez le parcours',
      text: 'Cliquez sur **Télécharger le GPX**. Ouvrez ensuite le fichier avec l’application de votre compteur.',
      why: 'Vérifiez que le parcours s’affiche sur le compteur avant de partir. Sur la place, il est trop tard.',
      at: (c) => `/calendrier?event=${nextRideId(c.world)}`,
      actions: [click({ among: '[role="dialog"][aria-modal="true"] a[href]', name: 'Télécharger le GPX' }, (c) => c.left.some((o) => o.kind === 'download'))],
      done: (c) => c.left.some((o) => o.kind === 'download' && o.what.endsWith('.gpx')),
    },
    {
      id: 'fermer',
      title: 'Cherchez une autre date',
      text: (c) => `Fermez la fiche, puis passez au **Mois suivant** pour voir ${monthAfter(c)}.`,
      at: '/calendrier',
      actions: [
        click(sheet, (c) => !c.sees(sheet)),
        click(button('Mois suivant', 'main button'), (c) => c.sees({ among: 'main h2', name: monthAfter(c) })),
      ],
      done: (c) => !c.sees(sheet) && c.sees({ among: 'main h2', name: monthAfter(c) }),
    },
    {
      id: 'agenda',
      title: 'Ne ratez plus une sortie',
      text: 'Touchez **S’abonner au calendrier** et choisissez votre agenda. Les sorties s’y ajoutent, et l’heure se corrige seule si le club la change.',
      why: 'Le fichier .ics proposé en bas de la fenêtre est une copie figée : elle ne suit pas les changements.',
      at: '/calendrier',
      actions: [
        click(button('S’abonner au calendrier', 'main button'), (c) => c.sees({ among: '[role="dialog"][aria-modal="true"] h3', name: 'Ajouter les sorties à votre agenda' })),
        click({ among: '[role="dialog"][aria-modal="true"] a[href]', name: 'Google Agenda' }, agenda),
      ],
      done: agenda,
    },
  ],
  questions: [
    {
      id: 'agenda-abonnement',
      ask: 'Pourquoi s’abonner plutôt que télécharger le fichier .ics ?',
      options: ['L’abonnement suit les changements d’heure', 'Le fichier est payant', 'L’abonnement affiche la météo'],
      answer: 0,
      because: 'Le fichier .ics est une photo du calendrier. L’abonnement, lui, se met à jour tout seul.',
    },
    {
      id: 'qui-vient',
      ask: 'Où voir qui roule samedi ?',
      options: ['Sur la fiche de la sortie, ou sous le sondage', 'Dans Actualités', 'Nulle part, c’est privé'],
      answer: 0,
      because: 'Les réponses au sondage alimentent la fiche de la sortie. Seuls les membres connectés voient les noms.',
    },
  ],
  keep: [
    'La fiche d’une sortie réunit l’heure, le parcours et les inscrits.',
    'Le GPX se charge la veille, pas sur la place.',
    'L’abonnement tient votre agenda à jour.',
  ],
};

/** « Janvier 2027 »: the month after the one the calendar opens on, which is the month of today. */
function monthAfter(c: StepContext): string {
  const first = `${addDaysIso(`${c.world.today.slice(0, 7)}-28`, 5).slice(0, 7)}-01`;
  return new Intl.DateTimeFormat('fr-BE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${first}T12:00:00Z`));
}
