const FLAG_STYLES = {
  other_department: { bg: "#DDF1EE", text: "#0B5E57", label: "Other department" },
  repeat: { bg: "#FCEFCF", text: "#6E4600", label: "Repeat" },
  contradicts_earlier_pass: {
    bg: "#FBE3DA",
    text: "#8A2C0D",
    label: "Contradicts last pass",
  },
  director_vs_client: { bg: "#EEE6FB", text: "#5B2A9E", label: "Director vs client" },
  needs_direction: { bg: "#E2ECFB", text: "#1E4A8C", label: "Needs direction" },
  approval_pending: { bg: "#E1F2E3", text: "#1F5E2A", label: "Approval pending" },
};

// Medium/low confidence flags use a dashed outline instead of a solid
// fill — the colour alone never carries the meaning, the label text
// always does too.
export default function FlagTag({ flagType, confidence, department }) {
  const style = FLAG_STYLES[flagType];
  if (!style) return null;

  const label =
    flagType === "other_department" && department
      ? `${style.label} · ${department}`
      : style.label;

  const isSoft = confidence === "medium" || confidence === "low";

  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium"
      style={
        isSoft
          ? {
              backgroundColor: "#FFFFFF",
              color: style.text,
              border: `1px dashed ${style.text}`,
            }
          : {
              backgroundColor: style.bg,
              color: style.text,
              border: "1px solid transparent",
            }
      }
    >
      {label}
    </span>
  );
}
