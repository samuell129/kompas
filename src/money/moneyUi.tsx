// Parts shared by the Money pages (Stage 8, drafts stage8-money-hub.png and stage8-money-details.png):
// the spending ring, the cashflow bars, progress bars, category dots and the category picker, the
// month switcher and the pills that move between the Money pages.
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ACCOUNT_TYPES, type AccountType } from './accounts';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';
import { Button, Chip } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { CATEGORIES, categoryLabel, colorOf, monthInitial, monthLabel, shiftMonth, type Flow } from './moneyModel';
import { rowPress, shrink } from '../ui/press';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';
import { underWhite } from '../ui/readable';

export const GREEN = '#1e9e4a';
export const RED = '#e5484d';
export const moneyHref = (page?: MoneyPage): Href => (page ? `/money-page/${page}` : '/money') as Href;

export const MONEY_PAGES = [
  { value: 'transactions', label: 'Transactions' },
  { value: 'budget', label: 'Budget' },
  { value: 'planned', label: 'Planned' },
  { value: 'stocks', label: 'Stocks' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'children', label: 'Children' },
  { value: 'rules', label: 'Rules' },
] as const;
export type MoneyPage = (typeof MONEY_PAGES)[number]['value'];
export const isMoneyPage = (p: unknown): p is MoneyPage => MONEY_PAGES.some((x) => x.value === p);

/** A ring of slices (spending by category) with a number in the middle. */
export function Ring({
  slices,
  size = 120,
  center,
  sub,
}: {
  slices: { value: number; color: string }[];
  size?: number;
  center: string;
  sub?: string;
}) {
  const t = useTheme();
  const stroke = size * 0.15;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0);
  let at = 0;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={`${center} ${sub ?? ''}`.trim()}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.line} strokeWidth={stroke} fill="none" opacity={0.35} />
        {total > 0 &&
          slices.map((s, i) => {
            const len = (s.value / total) * c;
            const dash = `${Math.max(0, len - 1)} ${c}`;
            const offset = -at;
            at += len;
            return (
              <Circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={s.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={dash}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
          })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={{ color: t.ink, fontWeight: '700', fontSize: size / 8 }}>{center}</Text>
        {!!sub && <Text style={{ color: t.mute, fontSize: Math.max(10, size / 13) }}>{sub}</Text>}
      </View>
    </View>
  );
}

/** Income (green) and expenses (red) for each month, with the month's initial under them. */
export function FlowBars({ flows, height = 130 }: { flows: Flow[]; height?: number }) {
  const t = useTheme();
  const max = Math.max(1, ...flows.flatMap((f) => [f.income, f.expenses]));
  const w = 24;
  const width = flows.length * w;
  const h = height - 16;
  return (
    <Svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      accessibilityLabel="Income and expenses per month"
    >
      {flows.map((f, i) => {
        const hi = (f.income / max) * h;
        const he = (f.expenses / max) * h;
        return [
          <Rect key={`i${i}`} x={i * w + 3} y={h - hi} width={8} height={hi} fill={GREEN} rx={1.5} />,
          <Rect key={`e${i}`} x={i * w + 12} y={h - he} width={8} height={he} fill={RED} rx={1.5} />,
          <SvgText key={`l${i}`} x={i * w + 12} y={height - 3} fontSize={8} fill={t.mute} textAnchor="middle">
            {monthInitial(f.month)}
          </SvgText>,
        ];
      })}
    </Svg>
  );
}

/** A thin bar filled to value/max; red when over. */
export function Progress({ value, max, color, height = 6 }: { value: number; max: number; color?: string; height?: number }) {
  const t = useTheme();
  const share = max > 0 ? Math.min(1, value / max) : 0;
  const over = max > 0 && value > max;
  return (
    <View style={{ height, borderRadius: height, backgroundColor: t.glass2, overflow: 'hidden', flex: 1 }}>
      <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: height, backgroundColor: over ? RED : (color ?? t.link) }} />
    </View>
  );
}

export function Dot({ color, size = 9 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />;
}

/** A coloured round letter (a payee, a child). */
export function Initial({ text, color }: { text: string; color: string }) {
  return (
    <View style={[styles.initial, { backgroundColor: underWhite(color) }]}>
      <Text style={styles.initialText}>{(text.trim()[0] ?? '·').toUpperCase()}</Text>
    </View>
  );
}

/** An account's type as a coloured picture. */
export function AccountIcon({ type }: { type: AccountType }) {
  const { color, ios, web } = ACCOUNT_TYPES[type];
  return (
    <View style={[styles.initial, { backgroundColor: color, borderRadius: 9 }]}>
      <SymbolView name={{ ios, android: web, web } as never} tintColor="#ffffff" size={18} />
    </View>
  );
}

/** A small coloured ticker badge (VWCE, BTC). */
export function Ticker({ text, color }: { text: string; color: string }) {
  return (
    <View style={[styles.ticker, { backgroundColor: underWhite(color) }]}>
      <Text numberOfLines={1} style={styles.tickerText}>
        {text}
      </Text>
    </View>
  );
}

/** Dot, name, and a right-hand text: one line of a legend. */
export function LegendRow({ color, label, right }: { color: string; label: string; right?: string }) {
  const t = useTheme();
  return (
    <View style={styles.legend}>
      <Dot color={color} />
      <Text numberOfLines={1} style={[t.type.small, { color: t.ink, flex: 1 }]}>
        {label}
      </Text>
      {!!right && <Text style={[t.type.small, { color: t.mute }]}>{right}</Text>}
    </View>
  );
}

/** A category as a small pill; pressing it opens the picker. */
export function CategoryPill({ category, onPress }: { category: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Category ${categoryLabel(category)}`}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.catPill, { borderColor: t.edge, backgroundColor: t.glass2 }, shrink(pressed)]}
    >
      <Dot color={colorOf(category)} size={7} />
      <Text numberOfLines={1} style={[t.type.small, { color: t.ink }]}>
        {categoryLabel(category)}
      </Text>
    </Pressable>
  );
}

/** The 11 categories to choose from. */
export function CategoryPicker({
  title,
  value,
  onPick,
  onClose,
  extra,
}: {
  title: string;
  value?: string;
  onPick: (category: string) => void;
  onClose: () => void;
  extra?: ReactNode;
}) {
  const t = useTheme();
  const grow = useGrowIn();
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard testID="category-picker" floating style={[styles.sheet, grow, { gap: t.space.md }]}>
          <Text {...SECTION_HEADING} numberOfLines={2} style={[t.type.section, { color: t.ink }]}>
            {title}
          </Text>
          <View style={styles.chips}>
            {CATEGORIES.map((c) => (
              <Chip
                key={c}
                label={categoryLabel(c)}
                accessibilityLabel={categoryLabel(c)}
                selected={c === value}
                onPress={() => onPick(c)}
              />
            ))}
          </View>
          {extra}
          <Button label="Cancel" variant="secondary" onPress={onClose} />
        </GlassCard>
      </View>
    </Modal>
  );
}

/** ‹ December 2026 ›. */
export function MonthNav({ month, onChange, max }: { month: string; onChange: (m: string) => void; max?: string }) {
  const t = useTheme();
  const next = shiftMonth(month, 1);
  return (
    <View style={styles.monthNav}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        onPress={() => onChange(shiftMonth(month, -1))}
        style={styles.arrow}
      >
        <Text style={{ color: t.link, fontSize: 20 }}>‹</Text>
      </Pressable>
      <Text style={[t.type.body, { color: t.ink, fontWeight: '600', minWidth: 130, textAlign: 'center' }]}>{monthLabel(month)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next month"
        disabled={!!max && next > max}
        onPress={() => onChange(next)}
        style={[styles.arrow, !!max && next > max && { opacity: 0.3 }]}
      >
        <Text style={{ color: t.link, fontSize: 20 }}>›</Text>
      </Pressable>
    </View>
  );
}

/** The row of pills on top of every Money page. */
export function MoneyPills({ page, onOpen }: { page: MoneyPage; onOpen: (href: Href) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
      <Chip label="‹ Money" accessibilityLabel="Money" onPress={() => onOpen(moneyHref())} />
      {MONEY_PAGES.map((p) => (
        <Chip
          key={p.value}
          label={p.label}
          accessibilityLabel={p.label}
          selected={p.value === page}
          onPress={() => p.value !== page && onOpen(moneyHref(p.value))}
        />
      ))}
    </ScrollView>
  );
}

/** A table row: cells laid out left to right; the first one grows. */
export function TableRow({ cells, head, onPress, label }: { cells: ReactNode[]; head?: boolean; onPress?: () => void; label?: string }) {
  const t = useTheme();
  const body = cells.map((c, i) => (
    <View key={i} style={i === 0 ? { flex: 2, minWidth: 0 } : { flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
      {typeof c === 'string' || typeof c === 'number' ? (
        <Text numberOfLines={1} style={[t.type.small, { color: head ? t.mute : t.ink, fontWeight: head ? '600' : '400' }]}>
          {String(c)}
        </Text>
      ) : (
        c
      )}
    </View>
  ));
  const style = [styles.tableRow, { borderTopColor: t.line }];
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [style, rowPress(pressed)]}>
      {body}
    </Pressable>
  ) : (
    <View style={style}>{body}</View>
  );
}

/** A number in green (gain) or red (loss). */
export function Signed({ text, n, strong }: { text: string; n: number; strong?: boolean }) {
  const t = useTheme();
  return (
    <Text numberOfLines={1} style={[t.type.small, { color: n > 0 ? t.gain : n < 0 ? t.loss : t.mute, fontWeight: strong ? '700' : '400' }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  initial: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  initialText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  ticker: { minWidth: 42, height: 24, paddingHorizontal: 6, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  tickerText: { color: '#ffffff', fontWeight: '800', fontSize: 11 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 130,
  },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 460, padding: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pills: { flexDirection: 'row', gap: 6 },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  arrow: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
