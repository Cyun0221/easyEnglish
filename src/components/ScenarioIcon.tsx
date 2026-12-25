import {
  BedDouble,
  Briefcase,
  Coffee,
  Map,
  MessagesSquare,
  PlaneTakeoff,
  Presentation,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

const SCENARIO_ICONS: Record<string, LucideIcon> = {
  cafe: Coffee,
  airport: PlaneTakeoff,
  travel: Map,
  hotel: BedDouble,
  restaurant: Utensils,
  shopping: ShoppingBag,
  meeting: Presentation,
  interview: Briefcase,
  doctor: Stethoscope,
  smalltalk: MessagesSquare,
  custom: Sparkles,
};

export function ScenarioIcon({
  scenarioId,
  size = 20,
}: {
  scenarioId: string;
  size?: number;
}) {
  const Icon = SCENARIO_ICONS[scenarioId] ?? MessagesSquare;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}
