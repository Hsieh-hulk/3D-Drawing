const common = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const EyeIcon = () => (
  <svg {...common}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const EyeOffIcon = () => (
  <svg {...common}>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

/** Point with dashed drop lines to the floor and an axis. */
export const GuidesIcon = () => (
  <svg {...common}>
    <circle cx="16" cy="5" r="2" fill="currentColor" stroke="none" />
    <path d="M16 8v8M16 16l-5 4M16 16h5" strokeDasharray="2 2.5" />
    <path d="M3 21h18" strokeOpacity="0.45" />
  </svg>
);

export const CloseIcon = ({ size = 22 }: { size?: number }) => (
  <svg {...common} width={size} height={size} strokeWidth={2.25}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const ChevronIcon = ({ up }: { up: boolean }) => (
  <svg {...common} style={{ transform: up ? 'rotate(180deg)' : undefined, transition: 'transform 0.2s' }}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/** Clock with a counter-clockwise arrow: the list of past updates. */
export const HistoryIcon = () => (
  <svg {...common}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5M12 7v5l4 2" />
  </svg>
);

export const UndoIcon = () => (
  <svg {...common}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);

export const RedoIcon = () => (
  <svg {...common}>
    <path d="M15 14l5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </svg>
);

export const CubeIcon = () => (
  <svg {...common}>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
  </svg>
);

/** Same cube as CubeIcon with the top face filled, so it reads as "look down from above". */
export const TopViewIcon = () => (
  <svg {...common}>
    <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
    <path d="M4 7.5l8 4.5 8-4.5M12 12v9" strokeOpacity="0.5" />
    <path d="M12 3l8 4.5-8 4.5-8-4.5L12 3z" fill="currentColor" />
  </svg>
);

export const WrenchIcon = () => (
  <svg {...common}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2.2" />
    <circle cx="9" cy="17" r="2.2" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...common} strokeWidth={2.5}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const MinusIcon = () => (
  <svg {...common} strokeWidth={2.5}>
    <path d="M5 12h14" />
  </svg>
);

/** Four corner brackets: fit everything into the view. */
export const FitIcon = () => (
  <svg {...common}>
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
  </svg>
);

export const DoubleChevronIcon = ({ left }: { left: boolean }) => (
  <svg {...common} style={{ transform: left ? undefined : 'rotate(180deg)' }}>
    <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />
  </svg>
);

export const TrashIcon = () => (
  <svg {...common}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

export const LockIcon = () => (
  <svg {...common}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

/** Breaks a solid apart: one solid piece and one dashed piece pulling away. */
export const UngroupIcon = () => (
  <svg {...common}>
    <rect x="3" y="3" width="9" height="9" rx="1.5" />
    <rect x="12" y="12" width="9" height="9" rx="1.5" strokeDasharray="3 2.5" />
  </svg>
);

export const ExpandIcon = ({ open }: { open: boolean }) => (
  <svg {...common} width={16} height={16} style={{ transform: open ? 'rotate(90deg)' : undefined, transition: 'transform 0.15s ease' }}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** The project mark (same drawing as public/favicon.svg), tinted by the surrounding text colour. */
export const AppIcon = () => (
  <svg width={26} height={26} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="m23.951,20.401l-.975-3.054c-.084-.262-.362-.406-.629-.324-.263.084-.408.365-.324.629l.837,2.618-4.018-2.643c.094-.292.157-.594.157-.909v-4.433c0-1.074-.579-2.072-1.512-2.605l-4-2.286c-.309-.176-.646-.271-.988-.328V2.309l2.155,2.053c.2.189.516.184.707-.018.19-.2.183-.517-.018-.707l-2.347-2.236c-.536-.534-1.409-.534-1.932-.012l-2.407,2.244c-.202.188-.213.505-.024.707.098.105.231.159.365.159.122,0,.244-.045.341-.135l2.159-2.012v4.713c-.342.058-.679.152-.988.328l-4,2.286c-.933.533-1.512,1.531-1.512,2.605v4.433c0,.315.063.617.157.909l-4.015,2.642.835-2.617c.084-.264-.062-.545-.324-.629-.268-.082-.544.062-.629.324L.04,20.436c-.18.736.273,1.481.979,1.651,0,0,2.932.913,2.981.913.213,0,.41-.137.477-.351.083-.263-.063-.544-.327-.626l-2.61-.819,4.09-2.691c.241.319.526.606.883.81l4,2.284c.451.258.983.387,1.488.392.506-.005,1.037-.133,1.488-.391l4-2.285c.357-.204.642-.492.883-.81l4.089,2.69-2.609.82c-.264.082-.41.363-.327.626.066.214.264.351.477.351.05,0,2.95-.904,2.95-.904.736-.179,1.189-.924,1.001-1.694Zm-12.451.538c-.17-.044-.336-.109-.492-.199l-4-2.285c-.622-.354-1.008-1.021-1.008-1.736v-4.433c0-.267.069-.521.169-.761l5.331,3.047v6.367Zm-4.719-10.217c.075-.058.143-.125.226-.173l4-2.286c.611-.35,1.373-.35,1.984,0l4,2.286c.084.048.152.114.226.173l-5.219,2.983-5.219-2.983Zm11.219,5.996c0,.716-.386,1.382-1.008,1.736l-4,2.286c-.156.089-.322.154-.492.198v-6.367l5.331-3.047c.1.24.169.493.169.761v4.433Z" />
  </svg>
);

/* Navigation rail */
export const InputIcon = () => (
  <svg {...common} width={22} height={22}>
    <path d="M3 6h12M3 11h8M3 16h5" />
    <path d="M13 20l.8-3.2 6-6 2.4 2.4-6 6z" />
  </svg>
);

export const TemplatesIcon = () => (
  <svg {...common} width={22} height={22}>
    <path d="M12 3l4.5 7.5h-9z" />
    <rect x="3.5" y="14" width="7" height="7" rx="1" />
    <circle cx="17" cy="17.5" r="3.5" />
  </svg>
);

/* Drawing tools */
export const PlacePointIcon = () => (
  <svg {...common}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
  </svg>
);

export const LineToolIcon = () => (
  <svg {...common}>
    <circle cx="5.5" cy="18.5" r="2.5" />
    <circle cx="18.5" cy="5.5" r="2.5" />
    <path d="M7.5 16.5l9-9" />
  </svg>
);

export const FaceToolIcon = () => (
  <svg {...common}>
    <path d="M8 6h13l-5 12H3z" />
  </svg>
);

export const MeasureToolIcon = () => (
  <svg {...common}>
    <path d="M4 4v16h16z" />
    <path d="M4 9h2.5M4 14h2.5M9 20v-2.5M14 20v-2.5" />
  </svg>
);

export const FeedbackIcon = () => (
  <svg {...common} width={22} height={22}>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L3 21Z" />
    <circle cx="8.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

export const ExportIcon = () => (
  <svg {...common} width={18} height={18}>
    <path d="M12 15V3M8 7l4-4 4 4" />
    <path d="M5 12v8h14v-8" />
  </svg>
);
