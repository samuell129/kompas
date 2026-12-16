// The four sections of Health & Fitness; each opens its own page of notes (/section/<id>).
export const HEALTH_SECTIONS = [
  { id: 'health', label: 'Health', picture: 'HEALTH.webp' },
  { id: 'fitness', label: 'Fitness', picture: 'FITNESS.webp' },
  { id: 'supplements', label: 'Supplements', picture: 'SUPPLEMENTS.webp' },
  { id: 'jidelnicek', label: 'Jídelníček', picture: 'JIDELNICEK.webp' },
] as const;

export type HealthSectionId = (typeof HEALTH_SECTIONS)[number]['id'];
export const healthSection = (id: string | undefined) => HEALTH_SECTIONS.find((s) => s.id === id);
