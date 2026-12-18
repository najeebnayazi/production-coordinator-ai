export const SHOW_CODE = "PWK";

// Every department this studio has, as written in the master schedule.
export const DEPARTMENTS = [
  "Script",
  "Assets",
  "Storyboard",
  "Layout",
  "Animation",
  "Lighting",
];

// The subset of departments the notes review tracker supports.
export const REVIEW_DEPARTMENTS = ["Storyboard", "Layout", "Animation", "Lighting"];

// One colour per department, used to tell episodes apart on the schedule
// grid (and reusable anywhere else a department needs a colour, like the
// dashboard).
export const DEPARTMENT_COLORS = {
  Script: "#0B5E57",
  Assets: "#6E4600",
  Storyboard: "#5B2A9E",
  Layout: "#1E4A8C",
  Animation: "#8A2C0D",
  Lighting: "#1F5E2A",
};
