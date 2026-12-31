export const SHOW_CODE = "PWK";

// The AI assistant's name, shown in RunnerPanel's header and in every
// "Ask Runner to..." button (Sprint 3, Story 6).
export const ASSISTANT_NAME = "Runner";

// The settings-table key for the demo-date override. Shared by lib/today.js
// (reads it for getToday()) and lib/db.js (reads it for timestamps that
// must agree with getToday(), like schedule_done.done_at) — kept here,
// not in either of those, since lib/today.js imports from lib/db.js and
// putting it in either would create a circular import.
export const DEMO_DATE_KEY = "demo_date";

// The source-of-truth Google Sheet the master schedule is imported from —
// linked from the Master Schedule page as an escape hatch back to it.
export const SCHEDULE_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1F2AzxuEhSO5R3SSWePxlSu9PXX35WFl2Nxd2YvcTpz4/edit";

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

// Departments a follow-up can be owned by that never appear in the master
// schedule itself — a follow-up can also be owned by any of DEPARTMENTS,
// or by Director, Client, or Production.
export const OTHER_DEPARTMENTS = ["FX", "Compositing", "Editorial"];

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

// Default attendees for a "Set up notes review call" dialog, per
// department — fictional people so the feature can be demoed without real
// email addresses. Director, Client and Production Coordinator are the
// same person show-wide; the supervisor changes per department. Removable
// (not addable) in the dialog.
export const REVIEW_ATTENDEES = {
  Script: [
    { role: "Director", name: "Alex Rivera", email: "alex.rivera@example.com" },
    { role: "Client", name: "Morgan Price", email: "morgan.price@example.com" },
    { role: "Script Supervisor", name: "Riley Chen", email: "riley.chen@example.com" },
    { role: "Production Coordinator", name: "Jamie Cole", email: "jamie.cole@example.com" },
  ],
  Assets: [
    { role: "Director", name: "Alex Rivera", email: "alex.rivera@example.com" },
    { role: "Client", name: "Morgan Price", email: "morgan.price@example.com" },
    { role: "Assets Supervisor", name: "Drew Patel", email: "drew.patel@example.com" },
    { role: "Production Coordinator", name: "Jamie Cole", email: "jamie.cole@example.com" },
  ],
  Storyboard: [
    { role: "Director", name: "Alex Rivera", email: "alex.rivera@example.com" },
    { role: "Client", name: "Morgan Price", email: "morgan.price@example.com" },
    { role: "Storyboard Supervisor", name: "Taylor Woods", email: "taylor.woods@example.com" },
    { role: "Production Coordinator", name: "Jamie Cole", email: "jamie.cole@example.com" },
  ],
  Layout: [
    { role: "Director", name: "Alex Rivera", email: "alex.rivera@example.com" },
    { role: "Client", name: "Morgan Price", email: "morgan.price@example.com" },
    { role: "Layout Supervisor", name: "Jordan Lee", email: "jordan.lee@example.com" },
    { role: "Production Coordinator", name: "Jamie Cole", email: "jamie.cole@example.com" },
  ],
  Animation: [
    { role: "Director", name: "Alex Rivera", email: "alex.rivera@example.com" },
    { role: "Client", name: "Morgan Price", email: "morgan.price@example.com" },
    { role: "Animation Supervisor", name: "Sam Ortiz", email: "sam.ortiz@example.com" },
    { role: "Production Coordinator", name: "Jamie Cole", email: "jamie.cole@example.com" },
  ],
  Lighting: [
    { role: "Director", name: "Alex Rivera", email: "alex.rivera@example.com" },
    { role: "Client", name: "Morgan Price", email: "morgan.price@example.com" },
    { role: "Lighting Supervisor", name: "Casey Kim", email: "casey.kim@example.com" },
    { role: "Production Coordinator", name: "Jamie Cole", email: "jamie.cole@example.com" },
  ],
};
