import type { Words } from "../lib/i18n";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSummary, useTimeline } from "../api/client";
import { storyDate, timelineStamp } from "../lib/time";
import { fonts, type Palette, sans } from "../theme/tokens";
import { Sheet, SheetMessage } from "./Sheet";
import { Bone, Shimmer } from "./Skeleton";
import { t } from "../lib/i18n";
import { Text } from "./Text";

export type StoryTab = "timeline" | "summary";

type Props = {
  palette: Palette;
  // The tab shown; null when the sheet is closed.
  tab: StoryTab | null;
  onTabChange: (tab: StoryTab) => void;
  story: { id: string; eventCount: number };
  // The Story's name, as the card's kicker shows it.
  title: string;
  // The card being read: marked in the timeline, and the point the summary is "as of".
  eventId: string;
  eventAt: string;
  // Called with every tab shown while the sheet was open (the tour moves on for each).
  onClose: (seen: StoryTab[]) => void;
  onOpen: (eventId: string) => void;
};

const TABS: { id: StoryTab; label: Words }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "summary", label: "Story so far" },
];

// Timeline and Story so far in one sheet, with tabs to switch between them without closing it.
export function StorySheet({ palette, tab, onTabChange, story, title, eventId, eventAt, onClose, onOpen }: Props) {
  const visible = tab !== null;
  // Keeps showing the last tab while the sheet slides away.
  const [shown, setShown] = useState<StoryTab>(tab ?? "timeline");
  const seen = useRef(new Set<StoryTab>());
  useEffect(() => {
    if (!tab) return;
    setShown(tab);
    seen.current.add(tab);
  }, [tab]);

  const close = () => {
    const tabs = [...seen.current];
    seen.current = new Set();
    onClose(tabs);
  };

  // Both load as the sheet opens, so switching tabs is instant.
  const timeline = useTimeline(story.id, visible);
  const summary = useSummary(story.id, eventId, visible);

  return (
    <Sheet
      palette={palette}
      visible={visible}
      title={title}
      subtitle={shown === "timeline" ? t("{n} updates", { n: story.eventCount }) : t("As of {date}", { date: storyDate(eventAt) })}
      top={<Segmented palette={palette} value={shown} onChange={onTabChange} />}
      onClose={close}
    >
      {shown === "timeline" ? (
        timeline.isPending ? (
          <TimelineSkeleton palette={palette} />
        ) : timeline.isError ? (
          <SheetMessage palette={palette} text={t("Couldn't load the timeline.")} action={{ label: t("Try again"), onPress: () => void timeline.refetch() }} />
        ) : (
          <View style={styles.list}>
            {timeline.data.items.map((item, i, items) => (
              <TimelineRow
                key={item.id}
                palette={palette}
                at={item.firstSeenAt}
                headline={item.headline}
                current={item.id === eventId}
                first={i === 0}
                last={i === items.length - 1}
                onPress={() => onOpen(item.id)}
              />
            ))}
          </View>
        )
      ) : summary.isPending ? (
        <Shimmer palette={palette} label={t("Loading the story so far")}>
          {[100, 97, 100, 92, 100, 95, 54].map((w, i) => (
            <Bone key={i} height={16} width={`${w}%`} style={{ marginTop: i === 0 ? 6 : 12 }} />
          ))}
        </Shimmer>
      ) : summary.isError ? (
        <SheetMessage palette={palette} text={t("Couldn't load the story so far.")} action={{ label: t("Try again"), onPress: () => void summary.refetch() }} />
      ) : !summary.data ? (
        // The first Event of a Story has no summary, and a new one can lag a tick behind.
        <SheetMessage palette={palette} text={t("There's no summary for this point in the story yet. The timeline lists every update.")} />
      ) : (
        <View style={styles.summary}>
          {summary.data.summary
            .split(/\n+/)
            .filter((paragraph) => paragraph.trim())
            .map((paragraph, i) => (
              <Text key={i} style={[styles.reading, { color: palette.body }]} textBreakStrategy="highQuality" lineBreakStrategyIOS="standard">
                {paragraph.trim()}
              </Text>
            ))}
        </View>
      )}
    </Sheet>
  );
}

function Segmented({ palette, value, onChange }: { palette: Palette; value: StoryTab; onChange: (tab: StoryTab) => void }) {
  return (
    <View style={[styles.segmented, { backgroundColor: palette.segment }]} accessibilityRole="tablist">
      {TABS.map(({ id, label }) => {
        const selected = id === value;
        return (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.segment, selected && [styles.segmentOn, { backgroundColor: palette.segmentOn }]]}
          >
            <Text style={[styles.segmentLabel, selected ? { ...sans.semibold, color: palette.ink } : { color: palette.muted }]}>{t(label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const STAMP_WIDTH = 64;
const DOT = 9;

type RowProps = { palette: Palette; at: string; headline: string; current: boolean; first: boolean; last: boolean; onPress: () => void };

// Time on the left, a dot on the rail, the headline on the right; the card being read is marked.
function TimelineRow({ palette, at, headline, current, first, last, onPress }: RowProps) {
  const stamp = timelineStamp(at);
  return (
    <Pressable
      disabled={current}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${stamp.day}, ${stamp.time}. ${headline}${current ? `. ${t("You're reading this")}` : ""}`}
      accessibilityState={{ selected: current }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.5 }]}
    >
      <View style={styles.stamp}>
        <Text style={[styles.time, { color: current ? palette.ink : palette.muted }]}>{stamp.time}</Text>
        <Text style={[styles.day, { color: palette.muted }]}>{stamp.day}</Text>
      </View>
      <View style={styles.rail}>
        <View style={[styles.line, { backgroundColor: palette.hairline }, first && styles.lineFirst, last && styles.lineLast]} />
        <View
          style={[
            styles.dot,
            current
              ? { backgroundColor: palette.accent, boxShadow: `0 0 0 4px ${palette.accent}33` }
              : { backgroundColor: palette.card, borderColor: palette.muted, borderWidth: 1.5 },
          ]}
        />
      </View>
      <View style={styles.rowText}>
        {current ? <Text style={[styles.here, { color: palette.accent }]}>{t("You're reading")}</Text> : null}
        <Text style={[styles.headline, current ? { ...sans.medium, color: palette.ink } : { color: palette.body }]}>{headline}</Text>
      </View>
    </Pressable>
  );
}

// Rows in the timeline's own layout, so nothing jumps when it loads. Also used by the Story screen.
export function TimelineSkeleton({ palette, rows = 4 }: { palette: Palette; rows?: number }) {
  return (
    <Shimmer palette={palette} label={t("Loading the timeline")}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <View style={[styles.stamp, { alignItems: "flex-end" }]}>
            <Bone height={11} width={48} style={{ marginTop: 3 }} />
          </View>
          <View style={styles.rail}>
            {i < rows - 1 ? <View style={[styles.line, styles.lineFirst, { backgroundColor: palette.hairline }]} /> : null}
            <Bone height={DOT} width={DOT} radius={DOT / 2} style={{ marginTop: 5 }} />
          </View>
          <View style={styles.rowText}>
            <Bone height={14} style={{ marginTop: 2 }} />
            <Bone height={14} width={i % 2 ? "48%" : "72%"} style={{ marginTop: 6 }} />
          </View>
        </View>
      ))}
    </Shimmer>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: "row", borderRadius: 10, padding: 3 },
  segment: { flex: 1, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  segmentOn: { boxShadow: "0 1px 3px rgba(0,0,0,0.12)" },
  segmentLabel: { ...sans.medium, fontSize: 13.5, includeFontPadding: false },
  list: { paddingTop: 4 },
  row: { flexDirection: "row", gap: 10 },
  stamp: { width: STAMP_WIDTH, alignItems: "flex-end", paddingTop: 1, paddingBottom: 20 },
  time: { ...sans.medium, fontSize: 13, lineHeight: 17, fontVariant: ["tabular-nums"], includeFontPadding: false },
  day: { ...sans.regular, fontSize: 11.5, lineHeight: 15, includeFontPadding: false },
  rail: { width: 18, alignItems: "center" },
  line: { position: "absolute", top: 0, bottom: 0, width: 1.5 },
  lineFirst: { top: 9 },
  lineLast: { bottom: undefined, height: 9 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: 5 },
  rowText: { flex: 1, paddingBottom: 20 },
  here: { ...sans.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.7, textTransform: "uppercase", marginBottom: 3, includeFontPadding: false },
  headline: { ...sans.regular, fontSize: 15.5, lineHeight: 21, includeFontPadding: false },
  summary: { gap: 14, paddingTop: 2 },
  reading: { fontFamily: fonts.reading, fontSize: 18, lineHeight: 28, includeFontPadding: false },
});
