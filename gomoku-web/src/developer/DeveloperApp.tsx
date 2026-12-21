import { Component, Fragment, Suspense, lazy, useEffect, useRef, type ReactNode } from "react";
import { Link, Navigate, Outlet, Route, Routes, matchPath, useLocation } from "react-router-dom";
import { Icon } from "../ui/Icon";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { DEVELOPER_SECTIONS, DEV_SITE_LABEL, PROJECT_SOURCE_URL } from "../app/links";
import { DeveloperOverview } from "./DeveloperPages";
import "./developer.css";

const Assets = lazy(async () => ({
  default: (await import("../routes/AssetPreviewRoute")).AssetPreviewRoute,
}));
const Lab = lazy(async () => ({
  default: (await import("../routes/LabReportRoute")).LabReportRoute,
}));
const Reviews = lazy(async () => ({
  default: (await import("./ReviewRoutes")).ReviewRoutes,
}));
const sections = [
  { to: "/dev/", match: "/dev/", label: "Overview" },
  ...DEVELOPER_SECTIONS,
];

class DeveloperRecovery extends Component<{ children: ReactNode; standalone: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <section>
        <h1>Page unavailable</h1>
        <p>Reload to try again.</p>
        <button className="uiAction uiActionPrimary" onClick={() => window.location.reload()}>
          Reload
        </button>{" "}
        <a className="uiAction uiActionNeutral" href={this.props.standalone ? "#/dev/" : import.meta.env.BASE_URL + "dev/"}>
          {DEV_SITE_LABEL} overview
        </a>
      </section>
    ) : (
      this.props.children
    );
  }
}
function DeveloperFrame({ standalone }: { standalone: boolean }) {
  const location = useLocation(),
    scroll = useRef<HTMLDivElement>(null),
    content = useRef<HTMLElement>(null),
    previous = useRef(location.pathname);
  useEffect(() => {
    if (previous.current !== location.pathname) {
      scroll.current?.scrollTo(0, 0);
      content.current?.focus({ preventScroll: true });
    }
    previous.current = location.pathname;
  }, [location.pathname]);
  return (
    <div className="dev-page" ref={scroll} tabIndex={-1}>
      <a
        className="dev-skip"
        href="#developer-content"
        onClick={(event) => {
          event.preventDefault();
          content.current?.focus();
          content.current?.scrollIntoView();
        }}
      >
        Skip to content
      </a>
      <div className="dev-shell">
        <header className="dev-header">
          <Link className="dev-brand" to="/dev/">
            GOMOKU2D <span>/ {DEV_SITE_LABEL.toUpperCase()}</span>
          </Link>
          <nav className="dev-project-links" aria-label="Project links">
            {standalone ? (
              <a className="uiAction uiActionPrimary" href="https://gomoku2d.byebyebryan.com/">
                <Icon name="play" />
                Play
              </a>
            ) : (
              <Link className="uiAction uiActionPrimary" to="/">
                <Icon name="play" />
                Play
              </Link>
            )}
            <a className="uiAction uiActionNeutral" href={PROJECT_SOURCE_URL}>
              Source
            </a>
          </nav>
        </header>
        <nav className="dev-nav" aria-label={`${DEV_SITE_LABEL} sections`}>
          {sections.map(({ to, label, match }) => (
            <Link key={to} to={to} aria-current={matchPath(match, location.pathname) ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <main id="developer-content" tabIndex={-1} ref={content}>
          <DeveloperRecovery key={location.pathname} standalone={standalone}>
            <Suspense fallback={<p aria-busy="true">Loading reference…</p>}>
              <Outlet />
            </Suspense>
          </DeveloperRecovery>
        </main>
        <footer className="dev-footer">
          <span>Gomoku2D · the work behind the game</span>
          <span>
            {DEVELOPER_SECTIONS.map(({ to, label }) => (
              <Fragment key={to}>
                <Link to={to}>{label}</Link> ·{" "}
              </Fragment>
            ))}
            <a href={`${import.meta.env.BASE_URL}assets/fonts/LICENSE.txt`}>PixelOperator license</a> ·{" "}
            <a href={`${import.meta.env.BASE_URL}assets/fonts/GomokuHan-OFL.txt`}>Gomoku Han and Picker licenses</a>
          </span>
        </footer>
      </div>
    </div>
  );
}
export function DeveloperNotFound() {
  useDocumentTitle("Reference not found");
  return (
    <section>
      <h1>Reference not found</h1>
      <p>Choose a developer section or return to the overview.</p>
      <Link className="uiAction uiActionNeutral" to="/dev/">
        {DEV_SITE_LABEL} overview
      </Link>
    </section>
  );
}
export function DeveloperApp({ standalone = false }: { standalone?: boolean }) {
  return (
    <Routes>
      <Route element={<DeveloperFrame standalone={standalone} />}>
        <Route path="/dev" element={<DeveloperOverview />} />
        <Route path="/dev/process" element={<Navigate to="/dev/reviews/" replace />} />
        <Route path="/dev/reviews/*" element={<Reviews />} />
        <Route path="/lab" element={<Lab />} />
        <Route path="/visuals" element={<Assets />} />
        <Route path="*" element={<DeveloperNotFound />} />
      </Route>
    </Routes>
  );
}
