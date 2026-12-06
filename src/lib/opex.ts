const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function getThirdFriday(year: number, monthIndex: number): Date {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const firstWeekday = firstDay.getUTCDay(); // 0 = Sun ... 5 = Fri ... 6 = Sat
  const firstFriday = 1 + ((5 - firstWeekday + 7) % 7);
  return new Date(Date.UTC(year, monthIndex, firstFriday + 14));
}

function subtractBusinessDays(date: Date, businessDays: number): Date {
  const d = new Date(date.getTime());
  let remaining = businessDays;
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() - 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining--;
    }
  }
  return d;
}

function formatDateEs(date: Date): string {
  const day = date.getUTCDate();
  const month = MONTHS_ES[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return `${day} de ${month} de ${year}`;
}

export interface OpexCycleInfo {
  cycleLabel: string;
  targetOpexIso: string;
  targetOpexLabel: string;
  opexShortLabel: string;
  entryStartIso: string;
  entryEndIso: string;
  entryStartLabel: string;
  entryWindowLabel: string;
}

/**
 * Calcula automáticamente el próximo ciclo OPEX (3er viernes del mes)
 * y su ventana de entrada (7 a 8 días hábiles antes) a partir de la fecha actual en NY.
 */
export function getNextOpexCycle(refDateStr?: string): OpexCycleInfo {
  const nyToday =
    refDateStr ||
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  const [yStr, mStr] = nyToday.split('-');
  let year = Number(yStr);
  let monthIndex = Number(mStr) - 1;

  let opexDate = getThirdFriday(year, monthIndex);
  let opexIso = opexDate.toISOString().split('T')[0];

  // Si ya pasó el 3er viernes del mes actual, avanzar al ciclo del mes siguiente
  if (nyToday > opexIso) {
    monthIndex += 1;
    if (monthIndex > 11) {
      monthIndex = 0;
      year += 1;
    }
    opexDate = getThirdFriday(year, monthIndex);
    opexIso = opexDate.toISOString().split('T')[0];
  }

  const entryStart = subtractBusinessDays(opexDate, 8);
  const entryEnd = subtractBusinessDays(opexDate, 7);

  const cycleLabel = `${MONTHS_ES[opexDate.getUTCMonth()]} ${opexDate.getUTCFullYear()}`;
  const targetOpexLabel = formatDateEs(opexDate);
  const opexShortLabel = `viernes ${opexDate.getUTCDate()} de ${MONTHS_ES[opexDate.getUTCMonth()]}`;
  const entryStartLabel = formatDateEs(entryStart);

  const sameMonth =
    entryStart.getUTCMonth() === entryEnd.getUTCMonth() &&
    entryStart.getUTCFullYear() === entryEnd.getUTCFullYear();

  const entryWindowLabel = sameMonth
    ? `${entryStart.getUTCDate()} al ${entryEnd.getUTCDate()} de ${MONTHS_ES[entryEnd.getUTCMonth()]} de ${entryEnd.getUTCFullYear()} (15:45 - 15:55 EST)`
    : `${entryStart.getUTCDate()} de ${MONTHS_ES[entryStart.getUTCMonth()]} al ${entryEnd.getUTCDate()} de ${MONTHS_ES[entryEnd.getUTCMonth()]} de ${entryEnd.getUTCFullYear()} (15:45 - 15:55 EST)`;

  return {
    cycleLabel,
    targetOpexIso: opexIso,
    targetOpexLabel,
    opexShortLabel,
    entryStartIso: entryStart.toISOString().split('T')[0],
    entryEndIso: entryEnd.toISOString().split('T')[0],
    entryStartLabel,
    entryWindowLabel,
  };
}

/**
 * Genera los próximos N ciclos OPEX mensuales a partir de la fecha actual en NY.
 */
export function getUpcomingOpexCycles(count = 6, refDateStr?: string): OpexCycleInfo[] {
  const cycles: OpexCycleInfo[] = [];
  const first = getNextOpexCycle(refDateStr);
  cycles.push(first);

  let currentOpexIso = first.targetOpexIso;
  for (let i = 1; i < count; i++) {
    const d = new Date(`${currentOpexIso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 10); // Avanza al siguiente mes
    const next = getNextOpexCycle(d.toISOString().split('T')[0]);
    cycles.push(next);
    currentOpexIso = next.targetOpexIso;
  }

  return cycles;
}
