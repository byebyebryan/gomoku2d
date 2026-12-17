import { Link } from "react-router-dom";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { Icon } from "../ui/Icon";
import {
  DEVELOPER_SECTIONS,
  DEV_SITE_LABEL,
  UI_DESIGN_ENTRY_LABEL,
  UI_DESIGN_ENTRY_PATH,
} from "../app/links";

export function DeveloperOverview() {
  useDocumentTitle(DEV_SITE_LABEL);
  return (
    <>
      <div className="dev-heading">
        <h1>Inside Gomoku2D</h1>
        <p className="dev-lead">See how the board is drawn, how the screens changed and how the bots play.</p>
      </div>
      <div className="dev-feature-list">
        {DEVELOPER_SECTIONS.map(({ to, icon, label, description }) => (
          <Link className="dev-feature" to={to} key={to}>
            <Icon name={icon} />
            <span>
              <h2>{label}</h2>
              <p>{description}</p>
            </span>
            <Icon name="next" />
          </Link>
        ))}
      </div>
      <div className="dev-columns dev-section">
        <section>
          <h2>Screens and UI reviews</h2>
          <p>
            Compare six screens from v0.6.2 on desktop and mobile, including
            landscape views and enlarged text. Later reviews follow individual changes.
          </p>
          <ul className="dev-record-list">
            <li>
              <Link to={UI_DESIGN_ENTRY_PATH}>{UI_DESIGN_ENTRY_LABEL}</Link>
            </li>
            <li>
              <Link to="/dev/reviews/replay-continuation-070/">Returning to a source replay</Link>
              <small>0.7.0 candidate · Try a move, then return to the same position</small>
            </li>
            <li>
              <Link to="/dev/reviews/my-games-publishing-065/">Publishing from My games</Link>
              <small>0.6.5 · Preview the final board before publishing</small>
            </li>
            <li>
              <Link to="/dev/reviews/replay-collections-064/">Replay collections</Link>
              <small>0.6.4 · Private study copies and public replay edits</small>
            </li>
          </ul>
        </section>
        <section>
          <h2>Three details to explore</h2>
          <ul className="dev-record-list">
            <li>
              <Link to="/visuals/?view=icons&compare=share,save,publish">
                Compare the sharing icons
              </Link>
              <small>How do Share, Save and Publish differ at 24 pixels?</small>
            </li>
            <li>
              <Link to="/dev/reviews/mobile-records-062/">Mobile records, before and after</Link>
              <small>See how much room the Profile header left for games in v0.6.2.</small>
            </li>
            <li>
              <Link to="/lab/?tab=analysis&match=match_0095__search-d1__vs__search-d3_pattern-eval">
                Could I11 have saved Black in game 95?
              </Link>
              <small>The search found a possible escape. See the moves it checked.</small>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
