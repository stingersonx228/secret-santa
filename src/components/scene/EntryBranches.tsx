import { firBranch, type BranchPaths } from "./geometry";

const WIDE = { w: 640, h: 900, left: firBranch(640, 900, 101), right: firBranch(640, 900, 202) };
const TALL = { w: 260, h: 900, left: firBranch(260, 900, 303, 10), right: firBranch(260, 900, 404, 10) };

function Branch({ paths, w, h, className }: { paths: BranchPaths; w: number; h: number; className: string }) {
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMinYMid slice"
      className={`h-full w-full overflow-visible ${className}`}
      aria-hidden
      focusable="false"
    >
      <path d={paths.bodies} fill="#081a17" stroke="#081a17" strokeWidth="6" strokeLinejoin="round" />
      <path d={paths.needlesDark} stroke="#0f2b25" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d={paths.stems} stroke="#2a1d16" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={paths.needlesMid} stroke="#17413a" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d={paths.needlesLight} stroke="#24584c" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Side({ side }: { side: "left" | "right" }) {
  return (
    <>
      <Branch paths={TALL[side]} w={TALL.w} h={TALL.h} className="sm:hidden" />
      <Branch paths={WIDE[side]} w={WIDE.w} h={WIDE.h} className="hidden sm:block" />
    </>
  );
}

/** Вход на сайт: еловые лапы закрывают экран и расступаются. При reduced motion сразу открыты. */
export function EntryBranches() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      <div className="entry-branch entry-branch--left absolute inset-y-0 left-0 w-[62%] sm:w-[58%]">
        <Side side="left" />
      </div>
      <div className="entry-branch entry-branch--right absolute inset-y-0 right-0 w-[62%] sm:w-[58%]">
        <Side side="right" />
      </div>
    </div>
  );
}
