import { Banknote, CheckCircle2, RotateCcw, Truck } from 'lucide-react';

export function HomeFeaturesSection({ returnPolicyDays }: { returnPolicyDays: number }) {
  const features = [
    {
      icon: CheckCircle2,
      title: 'Disponibilité vérifiée',
      description:
        'Aucune expédition à l’aveugle : nous confirmons le stock réel avec nos partenaires avant le départ du livreur.',
    },
    {
      icon: Truck,
      title: 'Livraison Abidjan transparente',
      description:
        'Tarif affiché selon votre commune, créneau au choix et code de confirmation à 4 chiffres à la remise du colis.',
    },
    {
      icon: Banknote,
      title: 'Espèces & Mobile Money',
      description:
        'Réglez en espèces à la livraison (avec monnaie préparée) ou par Wave, Orange Money, MTN MoMo et Moov Money.',
    },
    {
      icon: RotateCcw,
      title: `Retours sous ${returnPolicyDays} jours`,
      description:
        'Un article ne correspond pas ? Notre service client encadre l’échange ou le retour en toute transparence.',
    },
  ];

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
          Pourquoi commander sur BabiSource
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Un fonctionnement clair conçu pour les achats du quotidien à Abidjan.
        </p>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl p-8 sm:p-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        {features.map((feat) => {
          const Icon = feat.icon;
          return (
            <div key={feat.title} className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-teal-700">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 leading-snug">{feat.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{feat.description}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
