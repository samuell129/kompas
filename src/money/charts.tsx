// Money's two charts you can touch (22 Dec 2026, docs/mockups/round-3/charts.html): the months of income and
// expenses, and the ring of spending with its names.
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useReducedMotion } from '../ui/appearance';
import { ChartSlide, useLetGo } from '../ui/ChartSlide';
import { Segmented } from '../ui/controls';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { easeTo } from '../ui/motion';
import { rowPress } from '../ui/press';
import { useTheme } from '../ui/useTheme';
import { useWindowSize } from '../ui/useWindowSize';
import { categoryLabel, colorOf, flowOf, kc, lastMonths, monthInitial, monthLabel, signedKc, type Flow, type Tx } from './moneyModel';
import { Dot, GREEN, Kpi, LegendRow, RED } from './moneyUi';
import { slicePath } from './slicePath';

const inWords = (when: string, f: Flow) => `${when}: income ${kc(f.income)}, expenses ${kc(f.expenses)}, saved ${kc(f.saved)}`;
const useFlows = (txs: Tx[], month: string) => useMemo(() => lastMonths(month).map((m) => flowOf(m, txs)), [txs, month]);

const HEIGHT = 130;
/** Room over the bars for the name of the dashed line. */
const HEAD = 20;

/** Income (green) and expenses (red) for each month; the picked month stands out, with a line at its expenses. */
function FlowBars({ flows, picked, onPick, rest }: { flows: Flow[]; picked: number; onPick: (i: number) => void; rest: string }) {
  const t = useTheme();
  const still = useReducedMotion();
  const max = Math.max(1, ...flows.flatMap((f) => [f.income, f.expenses]));
  const f = flows[picked];
  const bar = (value: number, color: string) => (
    <View style={[styles.bar, { height: `${(Math.max(0, value) / max) * 100}%`, backgroundColor: color }]} />
  );
  return (
    <ChartSlide
      label="Income and expenses per month"
      count={flows.length}
      picked={picked}
      onPick={onPick}
      valueText={f ? inWords(monthLabel(f.month), f) : rest}
      style={{ marginTop: 8, paddingTop: HEAD }}
    >
      <View style={{ flexDirection: 'row' }}>
        {flows.map((x, i) => (
          <View key={x.month} style={[{ flex: 1 }, !still && easeTo('opacity', 160), !!f && i !== picked && { opacity: 0.4 }]}>
            <View style={styles.pair}>
              {bar(x.income, GREEN)}
              {bar(x.expenses, RED)}
            </View>
          </View>
        ))}
        {!!f && (
          <View
            testID="flow-level"
            pointerEvents="none"
            style={[
              styles.level,
              { borderColor: t.mute, transform: [{ translateY: -(Math.max(0, f.expenses) / max) * HEIGHT }] },
              !still && easeTo('transform', 220),
            ]}
          >
            {/* On the side away from the month, so it hides none of its bars. */}
            <Text
              numberOfLines={1}
              style={[
                styles.levelText,
                picked < flows.length / 2 ? { right: 0 } : { left: 0 },
                { backgroundColor: t.ink, color: t.solidCard },
              ]}
            >{`Expenses ${kc(f.expenses)}`}</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {flows.map((x, i) => (
          <Text
            key={x.month}
            style={[
              styles.initial,
              { color: i === picked ? t.ink : t.mute },
              i === picked && { fontWeight: '700', backgroundColor: t.glass2 },
            ]}
          >
            {monthInitial(x.month)}
          </Text>
        ))}
      </View>
    </ChartSlide>
  );
}

/** The Cashflow card: this month's figures or the year's, and those of the month you touch. */
export function Cashflow({ txs, month }: { txs: Tx[]; month: string }) {
  const t = useTheme();
  const [view, setView] = useState<'month' | 'year'>('month');
  const [picked, setPicked] = useState(-1);
  const flows = useFlows(txs, month);
  const sum = (k: 'income' | 'expenses' | 'saved') => flows.reduce((s, f) => s + f[k], 0);
  const own = view === 'month' ? flows[flows.length - 1] : { month, income: sum('income'), expenses: sum('expenses'), saved: sum('saved') };
  const ownName = view === 'month' ? monthLabel(month) : `${monthLabel(flows[0].month)} to ${monthLabel(month)}`;
  const flow = flows[picked] ?? own;
  return (
    <>
      <Segmented
        size="small"
        accessibilityLabel="Cashflow period"
        options={[
          { value: 'month', label: 'This month' },
          { value: 'year', label: '12 months' },
        ]}
        value={view}
        onChange={setView}
      />
      <Text style={[t.type.small, styles.when, { color: t.mute }]}>{flows[picked] ? monthLabel(flow.month) : ownName}</Text>
      <View style={styles.kpis}>
        <Kpi n={kc(flow.income)} label="Income" dot={GREEN} />
        <Kpi n={kc(flow.expenses)} label="Expenses" dot={RED} />
        <Kpi n={signedKc(flow.saved)} label="Saved" color={flow.saved >= 0 ? t.gain : t.loss} />
      </View>
      <FlowBars flows={flows} picked={picked} onPick={setPicked} rest={inWords(ownName, own)} />
    </>
  );
}

/** Transactions' "12 months": the bars, and under them the amounts of the touched month or of the page's. */
export function TwelveMonths({ txs, month }: { txs: Tx[]; month: string }) {
  const t = useTheme();
  const [picked, setPicked] = useState(-1);
  const flows = useFlows(txs, month);
  const own = flows[flows.length - 1];
  const flow = flows[picked] ?? own;
  return (
    <>
      <FlowBars flows={flows} picked={picked} onPick={setPicked} rest={inWords(monthLabel(own.month), own)} />
      <Text style={[t.type.small, styles.when, { color: t.mute }]}>{monthLabel(flow.month)}</Text>
      <LegendRow color={GREEN} label="Income" right={kc(flow.income)} />
      <LegendRow color={RED} label="Expenses" right={kc(flow.expenses)} />
    </>
  );
}

const SIZE = 148;
const OUTER = 73;
const INNER = 54;
/** A name each up to here; then the smallest are behind one row. */
const NAMED = 6;

/** Spending by category: a slice or a name shows its amount in the middle; again, and the total is back. */
export function SpendingRing({
  spending,
  right,
  stacked,
  all,
}: {
  /** Largest first. */
  spending: { category: string; spent: number }[];
  /** The end of a category's row; its share by default. */
  right?: (s: { category: string; spent: number }) => string;
  /** The ring over its names. */
  stacked?: boolean;
  /** Every name at once. */
  all?: boolean;
}) {
  const t = useTheme();
  const still = useReducedMotion();
  const phone = useWindowSize().width < SIDEBAR_MIN_WIDTH;
  const box = useRef<ComponentRef<typeof View>>(null);
  const [kept, setKept] = useState<string | null>(null);
  const [under, setUnder] = useState<string | null>(null); // under the mouse
  const [more, setMore] = useState(false);
  useLetGo(box, () => setKept(null));
  const total = spending.reduce((s, x) => s + x.spent, 0);
  const share = (n: number) => `${Math.round((n / total) * 100)} %`;
  const picked = spending.find((s) => s.category === under) ?? spending.find((s) => s.category === kept);
  const toggle = (c: string) => setKept((k) => (k === c ? null : c));
  const named = all || more || spending.length <= NAMED + 1 ? spending : spending.slice(0, NAMED);
  const small = spending.slice(named.length);
  const amount = kc(picked ? picked.spent : total);
  const enter = (c: string) => () => setUnder(c);
  const leave = (c: string) => () => setUnder((u) => (u === c ? null : u));
  // On the web the drawing library's own onPress leaves warnings, and it drops an onClick: so the capture one,
  // and the page's pointer events, which its types do not name.
  const touch = (c: string): object =>
    Platform.OS === 'web'
      ? {
          onClickCapture: () => toggle(c),
          // A touch also plays a mouse's part afterwards, and would hold the slice: a real mouse only.
          onPointerEnter: (e: { pointerType?: string }) => e.pointerType === 'mouse' && setUnder(c),
          onPointerLeave: leave(c),
          style: [{ cursor: 'pointer' }, !still && easeTo('opacity', 160)],
        }
      : { onPress: () => toggle(c) };
  const row = [styles.name, { minHeight: phone ? 44 : 32 }];
  const slices = spending.map((s, i) => {
    const before = spending.slice(0, i).reduce((sum, x) => sum + x.spent, 0);
    return { ...s, ...slicePath((before / total) * 2 * Math.PI, ((before + s.spent) / total) * 2 * Math.PI, INNER, OUTER, SIZE / 2) };
  });
  return (
    <View ref={box} style={stacked ? { gap: 10 } : styles.beside}>
      <View
        style={styles.ring}
        accessible
        role="img"
        accessibilityLabel={picked ? `${categoryLabel(picked.category)} ${amount}, ${share(picked.spent)}` : `${amount} spent`}
      >
        <Svg width={SIZE} height={SIZE}>
          {slices.length === 1 ? (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={(OUTER + INNER) / 2}
              fill="none"
              stroke={colorOf(slices[0].category)}
              strokeWidth={OUTER - INNER}
            />
          ) : (
            slices.map((s) => (
              <Path
                key={s.category}
                testID="slice"
                d={s.d}
                fill={colorOf(s.category)}
                stroke={colorOf(s.category)}
                strokeWidth={s.stroke}
                strokeLinejoin="round"
                opacity={picked && picked.category !== s.category ? 0.28 : 1}
                {...touch(s.category)}
              />
            ))
          )}
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.middle]} pointerEvents="none">
          {!!picked && <Text style={[styles.midSmall, { color: t.mute }]}>{categoryLabel(picked.category)}</Text>}
          <Text numberOfLines={1} style={{ color: t.ink, fontWeight: '700', fontSize: Math.min(18, Math.max(11, 172 / amount.length)) }}>
            {amount}
          </Text>
          <Text style={[styles.midSmall, { color: t.mute }]}>{picked ? share(picked.spent) : 'spent'}</Text>
        </View>
      </View>
      <View style={stacked ? undefined : styles.names}>
        {named.map((s) => {
          const on = picked?.category === s.category;
          return (
            <Pressable
              key={s.category}
              accessibilityRole="button"
              accessibilityLabel={`${categoryLabel(s.category)}, ${kc(s.spent)}, ${share(s.spent)}`}
              aria-pressed={kept === s.category}
              onPress={() => toggle(s.category)}
              onHoverIn={enter(s.category)}
              onHoverOut={leave(s.category)}
              style={({ pressed }) => [row, on && { backgroundColor: t.glass2 }, rowPress(pressed, 0)]}
            >
              <Dot color={colorOf(s.category)} />
              <Text style={[t.type.small, styles.label, { color: t.ink }, on && { fontWeight: '600' }]}>{categoryLabel(s.category)}</Text>
              <Text style={[t.type.small, styles.end, { color: t.mute }]}>{right ? right(s) : share(s.spent)}</Text>
            </Pressable>
          );
        })}
        {small.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Show ${small.length} smaller`}
            onPress={() => setMore(true)}
            style={({ pressed }) => [row, rowPress(pressed, 0)]}
          >
            <Text style={[t.type.small, styles.label, { color: t.link, fontWeight: '600' }]}>{`${small.length} smaller`}</Text>
            <Text style={[t.type.small, styles.end, { color: t.mute }]}>{share(small.reduce((s, x) => s + x.spent, 0))}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, paddingHorizontal: 3 },
  bar: { flex: 1, maxWidth: 14, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  initial: { flex: 1, fontSize: 11, lineHeight: 20, textAlign: 'center', borderRadius: 6 },
  level: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed' },
  levelText: {
    position: 'absolute',
    bottom: 4,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    paddingHorizontal: 6,
    borderRadius: 6,
    overflow: 'hidden',
  },
  when: { fontWeight: '600', marginTop: 10, marginBottom: 6 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  beside: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  ring: { width: SIZE, height: SIZE, marginHorizontal: 'auto' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  midSmall: { fontSize: 12, lineHeight: 16 },
  names: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  name: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    columnGap: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  label: { flexGrow: 1, maxWidth: '85%' },
  end: { marginLeft: 'auto' },
});
