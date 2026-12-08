// Tasks (spec 8.5): the header line, four count tiles, filters, the tasks grouped by when they
// are due (List), and the Quick tasks and To buy lists at the bottom.
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { dayKey } from "../days/dates";
import { useRecordList, useRecords } from "../records/useRecords";
import { AREAS } from "../settings/sharedSettings";
import { Chip, Segmented, TextField } from "../ui/controls";
import { Card } from "../ui/Card";
import { SIDEBAR_MIN_WIDTH } from "../ui/GlassTabBar";
import { Surface } from "../ui/glass";
import { useNow } from "../ui/useNow";
import { usePersistentFlag } from "../ui/usePersistentFlag";
import { useTheme } from "../ui/useTheme";
import { Board } from "./Board";
import { statusForColumn } from "./drag";
import { ListCard } from "./ListCard";
import { TaskRow } from "./TaskRow";
import {
  doneRecently,
  listGroup,
  matches,
  taskCounts,
  toTask,
  withStatus,
  type Column,
  type ListGroup,
  type Task,
} from "./task";

const GROUPS: { key: ListGroup; title: string }[] = [
  { key: "overdue", title: "Overdue" },
  { key: "today", title: "Today" },
  { key: "week", title: "This week" },
  { key: "later", title: "Later" },
  { key: "nodate", title: "No date" },
];

const PRIORITIES = [
  { value: "any", label: "Any priority" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
] as const;

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** Projects by id, for the name shown on each task. */
export function useProjectNames(): Map<string, string> {
  const entries = useRecordList("projects");
  return useMemo(
    () =>
      new Map(
        entries.map((e) => [
          String(e.fields.id),
          String(e.fields.name ?? e.path),
        ]),
      ),
    [entries],
  );
}

export function useTasks(): Task[] {
  const entries = useRecordList("tasks");
  return useMemo(() => entries.map(toTask), [entries]);
}

function Tile({
  label,
  value,
  warn,
}: {
  label: string;
  value: number;
  warn?: boolean;
}) {
  const t = useTheme();
  return (
    <Surface
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={styles.tile}
    >
      <Text
        style={[
          styles.tileValue,
          { color: warn && value > 0 ? t.danger : t.ink },
        ]}
      >
        {value}
      </Text>
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
    </Surface>
  );
}

export function TasksScreen({
  onOpenTask,
}: {
  onOpenTask: (id: string) => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const now = useNow(60_000);
  const tasks = useTasks();
  const projects = useProjectNames();
  const projectEntries = useRecordList("projects");
  const [area, setArea] = useState<string | undefined>();
  const [project, setProject] = useState<string | undefined>();
  const [priority, setPriority] =
    useState<(typeof PRIORITIES)[number]["value"]>("any");
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);
  const records = useRecords();
  // Board or List, remembered on this device; until chosen: Board on wide windows, List on the phone.
  const [chosen, setChosen] = usePersistentFlag("tasks.view.chosen");
  const [boardFlag, setBoardFlag] = usePersistentFlag("tasks.view.board");
  const board = chosen ? boardFlag : wide;
  const setView = (v: "board" | "list") => {
    setChosen(true);
    setBoardFlag(v === "board");
  };

  const counts = taskCounts(tasks, now);
  const filter = {
    area,
    project,
    priority: priority === "any" ? undefined : priority,
    text,
  };
  const shown = tasks.filter((x) => matches(x, filter));
  const open = shown.filter((x) => x.status !== "done");
  const done = doneRecently(shown, now);
  const activeProjects = projectEntries.filter(
    (e) => (e.fields.status ?? "active") === "active",
  );

  const byId = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks]);
  const move = (task: Task, col: Column) =>
    void records
      .update(task.id, (f) => withStatus(f, statusForColumn(col), dayKey(now)))
      .catch((e) => console.warn("Moving the task failed", e));

  const row = (task: Task) => (
    <TaskRow
      key={task.id}
      task={task}
      now={now}
      projectName={task.project ? projects.get(task.project) : undefined}
      onOpen={onOpenTask}
    />
  );

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      <View style={[styles.head, { gap: t.space.sm }]}>
        <Text style={[styles.sub, { color: t.onWall2, flexShrink: 1 }]}>
          {`${counts.open} open across ${plural(counts.projects, "project")} · ${counts.overdue} overdue`}
        </Text>
        <Segmented
          size="small"
          accessibilityLabel="View"
          options={[
            { value: "board", label: "Board" },
            { value: "list", label: "List" },
          ]}
          value={board ? "board" : "list"}
          onChange={setView}
        />
      </View>

      <View style={[styles.tiles, { gap: t.space.sm }]}>
        <Tile label="Open" value={counts.open} />
        <Tile label="Due this week" value={counts.dueThisWeek} />
        <Tile label="Overdue" value={counts.overdue} warn />
        <Tile label="Done this week" value={counts.doneThisWeek} />
      </View>

      <View style={{ gap: t.space.sm }}>
        <View style={styles.chips}>
          <Chip
            label="All"
            selected={!area}
            onPress={() => setArea(undefined)}
          />
          {AREAS.map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              selected={area === a.id}
              onPress={() => setArea(area === a.id ? undefined : a.id)}
            />
          ))}
        </View>
        {activeProjects.length > 0 && (
          <View style={styles.chips}>
            <Chip
              label="All projects"
              selected={!project}
              onPress={() => setProject(undefined)}
            />
            {activeProjects.map((e) => {
              const id = String(e.fields.id);
              return (
                <Chip
                  key={id}
                  label={String(e.fields.name ?? "")}
                  selected={project === id}
                  onPress={() => setProject(project === id ? undefined : id)}
                />
              );
            })}
          </View>
        )}
        <Segmented
          size="small"
          accessibilityLabel="Priority"
          options={PRIORITIES}
          value={priority}
          onChange={setPriority}
        />
        <TextField
          accessibilityLabel="Search tasks"
          placeholder="Search tasks"
          value={text}
          onChangeText={setText}
        />
      </View>

      {board ? (
        <Board
          tasks={shown}
          byId={byId}
          now={now}
          wide={wide}
          projectName={(id) => (id ? projects.get(id) : undefined)}
          onOpen={onOpenTask}
          onMove={move}
        />
      ) : (
        <>
          {open.length === 0 && (
            <Text style={[t.type.body, { color: t.onWall2 }]}>
              No open tasks
            </Text>
          )}
          {GROUPS.map((g) => {
            const items = open.filter((x) => listGroup(x, now) === g.key);
            if (!items.length) return null;
            return (
              <View key={g.key} testID={`group-${g.key}`}>
                <Card
                  title={g.title}
                  right={
                    <Text
                      style={[
                        t.type.small,
                        { color: g.key === "overdue" ? t.danger : t.mute },
                      ]}
                    >
                      {items.length}
                    </Text>
                  }
                >
                  {items.map(row)}
                </Card>
              </View>
            );
          })}

          {done.length > 0 && (
            <View style={{ gap: t.space.sm }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Done in the last two weeks (${done.length})`}
                accessibilityState={{ expanded: showDone }}
                onPress={() => setShowDone(!showDone)}
              >
                <Text
                  style={[t.type.body, { color: t.onWall, fontWeight: "600" }]}
                >
                  {`${showDone ? "▾" : "▸"} Done in the last two weeks (${done.length})`}
                </Text>
              </Pressable>
              {showDone && <Card title="Done">{done.map(row)}</Card>}
            </View>
          )}
        </>
      )}

      <View style={[wide && styles.pair, { gap: t.space.md }]}>
        <View style={wide && styles.half}>
          <ListCard listId="quick-tasks" />
        </View>
        <View style={wide && styles.half}>
          <ListCard listId="to-buy" />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 120,
    maxWidth: 1100,
    width: "100%",
    alignSelf: "center",
  },
  sub: { fontSize: 15, fontWeight: "600" },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tiles: { flexDirection: "row", flexWrap: "wrap" },
  tile: { flexGrow: 1, flexBasis: 140, padding: 12, gap: 2 },
  tileValue: { fontSize: 26, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pair: { flexDirection: "row", alignItems: "flex-start" },
  half: { flex: 1, minWidth: 0 },
});
