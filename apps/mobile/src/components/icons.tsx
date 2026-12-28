import Svg, { Circle, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";

// Paths copied from the design artboard (24 × 24 grid, stroke 1.75).
type IconProps = { color: string; size?: number };

const stroke = (color: string) => ({
  fill: "none",
  stroke: color,
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export function ClockIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="12" cy="12" r="9" />
      <Polyline points="12 7 12 12 15.5 14" />
    </Svg>
  );
}

// Story so far: a page of text, read as "the summary".
export function SummaryIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Rect x="4" y="3" width="16" height="18" rx="3.5" />
      <Line x1="8" x2="16" y1="8" y2="8" />
      <Line x1="8" x2="16" y1="12" y2="12" />
      <Line x1="8" x2="12.5" y1="16" y2="16" />
    </Svg>
  );
}

export function ExternalIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M15 3h6v6" />
      <Path d="M10 14 21 3" />
      <Path d="M18 13v4.5a3.5 3.5 0 0 1-3.5 3.5h-8A3.5 3.5 0 0 1 3 17.5v-8A3.5 3.5 0 0 1 6.5 6H11" />
    </Svg>
  );
}

// The platform-neutral share glyph: an arrow up out of a box.
export function ShareIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M12 3.5v11" />
      <Path d="M8 7.5l4-4 4 4" />
      <Path d="M7.5 10.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-1.5" />
    </Svg>
  );
}

// The card's action pill: three joined nodes.
export function ShareNodesIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="18" cy="5" r="3" />
      <Circle cx="6" cy="12" r="3" />
      <Circle cx="18" cy="19" r="3" />
      <Line x1="8.6" x2="15.4" y1="13.5" y2="17.5" />
      <Line x1="15.4" x2="8.6" y1="6.5" y2="10.5" />
    </Svg>
  );
}

export function CloseIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Line x1="6" x2="18" y1="6" y2="18" />
      <Line x1="18" x2="6" y1="6" y2="18" />
    </Svg>
  );
}

export function CompassIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="12" cy="12" r="9.5" />
      <Polygon points="15.8 8.2 13.9 13.9 8.2 15.8 10.1 10.1 15.8 8.2" />
    </Svg>
  );
}

// Filled when active; the door is cut out in the background colour.
export function HomeIcon({ color, size = 24, filled, cutout }: IconProps & { filled: boolean; cutout: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} fill={filled ? color : "none"}>
      <Path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <Path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" stroke={filled ? cutout : color} />
    </Svg>
  );
}

export function PersonIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <Circle cx="12" cy="7" r="4" />
    </Svg>
  );
}

// Google's four-colour "G", as Google's sign-in branding guidelines require (never recoloured).
export function GoogleMark({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

export function CheckIcon({ color, size = 28 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} strokeWidth={2.25}>
      <Polyline points="5 12.5 10 17.5 19 7" />
    </Svg>
  );
}

// Account page rows: same 24-grid line style.
// Filled once the card is saved.
export function BookmarkIcon({ color, size = 22, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} fill={filled ? color : "none"}>
      <Path d="M6 3.5h12v17l-6-4.25-6 4.25z" />
    </Svg>
  );
}

// Read aloud: a speaker with sound waves.
export function SpeakerIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <Path d="M15.5 9a4 4 0 0 1 0 6" />
      <Path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
    </Svg>
  );
}

// Read aloud while speaking: two bars.
export function PauseIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} fill={color}>
      <Rect x="6.5" y="5" width="3.5" height="14" rx="1" />
      <Rect x="14" y="5" width="3.5" height="14" rx="1" />
    </Svg>
  );
}

// Driving mode: its button on the home screen, a car seen from the front.
export function CarIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M5 10l1.5-3.74A2 2 0 0 1 8.36 5h7.28a2 2 0 0 1 1.86 1.26L19 10" />
      <Path d="M3 8l2 2M21 8l-2 2" />
      <Rect x="3" y="10" width="18" height="8" rx="2" />
      <Path d="M7 14h.01M17 14h.01" strokeWidth={2.2} />
      <Path d="M5 18v2M19 18v2" />
    </Svg>
  );
}

// Driving mode: the player's controls.
export function PlayIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} fill={color}>
      <Path d="M8 5.5v13l10.5-6.5z" />
    </Svg>
  );
}

export function NextTrackIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M6 6v12l8.5-6z" fill={color} />
      <Line x1="18" x2="18" y1="6" y2="18" strokeWidth={2.6} />
    </Svg>
  );
}

export function PreviousTrackIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M18 6v12l-8.5-6z" fill={color} />
      <Line x1="6" x2="6" y1="6" y2="18" strokeWidth={2.6} />
    </Svg>
  );
}

export function MoreTextIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M5 6h14M5 11h14M5 16h8" />
    </Svg>
  );
}

export function AgainIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 4v3.5H8" />
    </Svg>
  );
}

export function BellIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <Path d="M10 21h4" />
    </Svg>
  );
}

export function ContrastIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 3a9 9 0 0 1 0 18z" fill={color} />
    </Svg>
  );
}

export function LanguageIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18" />
    </Svg>
  );
}

export function InfoIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="12" cy="12" r="9" />
      <Line x1="12" x2="12" y1="11" y2="16.5" />
      <Line x1="12" x2="12.01" y1="7.5" y2="7.5" />
    </Svg>
  );
}

export function ShieldIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z" />
    </Svg>
  );
}

export function DocumentIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z" />
      <Polyline points="14 3 14 8 19 8" />
      <Line x1="8.5" x2="15.5" y1="13" y2="13" />
      <Line x1="8.5" x2="13" y1="16.5" y2="16.5" />
    </Svg>
  );
}

export function MailIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Polyline points="4 7 12 13 20 7" />
    </Svg>
  );
}

export function SignOutIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M9 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3H9" />
      <Polyline points="16 17 21 12 16 7" />
      <Line x1="21" x2="9" y1="12" y2="12" />
    </Svg>
  );
}

export function ChevronIcon({ color, size = 18 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Polyline points="9 6 15 12 9 18" />
    </Svg>
  );
}

// Goes back, on every screen that opens over another. A cross only clears a field or marks a wrong answer.
export function BackIcon({ color, size = 24 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M20 12H4.5" />
      <Path d="m10.5 5.5-6.5 6.5 6.5 6.5" />
    </Svg>
  );
}

// A small burst: "picked for you", shown with a Soon label until personalised news exists.
export function SparkIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Line x1="12" x2="12" y1="3" y2="7.5" />
      <Line x1="12" x2="12" y1="16.5" y2="21" />
      <Line x1="3" x2="7.5" y1="12" y2="12" />
      <Line x1="16.5" x2="21" y1="12" y2="12" />
      <Line x1="5.6" x2="8.8" y1="5.6" y2="8.8" />
      <Line x1="15.2" x2="18.4" y1="15.2" y2="18.4" />
      <Line x1="5.6" x2="8.8" y1="18.4" y2="15.2" />
      <Line x1="15.2" x2="18.4" y1="8.8" y2="5.6" />
    </Svg>
  );
}

export function PlusIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Line x1="12" x2="12" y1="5" y2="19" />
      <Line x1="5" x2="19" y1="12" y2="12" />
    </Svg>
  );
}

export function PinIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M12 21.5c4.5-4.6 7-8.2 7-11.5a7 7 0 1 0-14 0c0 3.3 2.5 6.9 7 11.5z" />
      <Circle cx="12" cy="10" r="2.5" />
    </Svg>
  );
}

export function SearchIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Circle cx="11" cy="11" r="7" />
      <Line x1="16.2" x2="21" y1="16.2" y2="21" />
    </Svg>
  );
}

// Reading streak.
export function FlameIcon({ color, size = 22, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} fill={filled ? color : "none"}>
      <Path d="M12 21c-3.6 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.6-8.3.4 1.7 1.3 2.9 2.4 3.6.3-2.9 1.6-5.4 3.7-7.1-.2 3.1 1 5 2.2 6.6 1 1.4 1.6 3 1.6 5.2 0 3.6-3.4 6.2-7 6.2z" />
    </Svg>
  );
}

// Daily quiz: a question mark in a speech bubble.
export function QuizIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17h0A1.5 1.5 0 0 1 4 15.5z" />
      <Path d="M10 8.6a2.1 2.1 0 1 1 2.9 2c-.6.3-.9.7-.9 1.3v.3" />
      <Line x1="12" x2="12.01" y1="14.6" y2="14.6" />
    </Svg>
  );
}

// Edit profile: take a photo.
export function CameraIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h2.6l1.6-2.2A1 1 0 0 1 10 4.4h4a1 1 0 0 1 .8.4L16.4 7H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z" />
      <Circle cx="12" cy="12.8" r="3.4" />
    </Svg>
  );
}

// Edit profile: choose from the photo library.
export function PhotoIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
      <Circle cx="9" cy="9.5" r="1.6" />
      <Polyline points="20.5 15.5 15.5 10.5 6.5 19.5" />
    </Svg>
  );
}

// A field that cannot be edited here (the email comes from Google).
export function LockIcon({ color, size = 18 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      <Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </Svg>
  );
}

export function TrashIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Line x1="4" x2="20" y1="6.5" y2="6.5" />
      <Path d="M9 6.5V4.8A.8.8 0 0 1 9.8 4h4.4a.8.8 0 0 1 .8.8v1.7" />
      <Path d="M6 6.5l.9 12.6A1 1 0 0 0 7.9 20h8.2a1 1 0 0 0 1-.9L18 6.5" />
    </Svg>
  );
}

// The small badge on the profile photo that says it can be edited.
export function PencilIcon({ color, size = 14 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)} strokeWidth={2.2}>
      <Path d="M15.5 4.5l4 4L8.5 19.5 4 20l.5-4.5z" />
      <Line x1="13" x2="17" y1="7" y2="11" />
    </Svg>
  );
}

// The F of the FirstReport logo with its speed lines, half their length in the full logo so the letter stays large.
// `size` is its width. The same points as MARK in scripts/build-logos.py (the notification icon); change both together.
export function MarkIcon({ size = 20, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={(size * 209) / 293} viewBox="320 527 293 209">
      <Path
        d="M355 548 471 527H613L607 565H513L505 613H586L580 651H499L484 736H440L346 715 446 692 448 680 320 660 455 637 457 623 321 603 464 583 466 569Z"
        fill={color}
      />
    </Svg>
  );
}

export function BoltIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z" />
    </Svg>
  );
}

export function MoonIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
    </Svg>
  );
}

export function SlidersIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M5 7h9M18 7h1M5 17h1M10 17h9" />
      <Circle cx="16" cy="7" r="2" />
      <Circle cx="8" cy="17" r="2" />
    </Svg>
  );
}

// House ads: the Call button.
export function PhoneIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M5 3.5h3.2l1.6 4.3-2.1 1.4a11.5 11.5 0 0 0 7.1 7.1l1.4-2.1 4.3 1.6V19a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2Z" />
    </Svg>
  );
}

// House ads: the arrow after the button's label.
export function ArrowRightIcon({ color, size = 18 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...stroke(color)}>
      <Path d="M5 12h14" />
      <Path d="m13 6 6 6-6 6" />
    </Svg>
  );
}
