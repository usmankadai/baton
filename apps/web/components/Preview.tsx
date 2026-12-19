export function Preview({ html, replaying }: { html: string | undefined; replaying: boolean }) {
  return (
    <div className="preview">
      <div className="preview-bar">
        index.html {replaying && <span className="badge warn">replay</span>}
      </div>
      {html ? (
        // sandbox without allow-same-origin: agent-written code can't touch this app.
        <iframe title="Live preview" sandbox="allow-scripts" srcDoc={html} />
      ) : (
        <div className="empty muted">Nothing built yet.</div>
      )}
    </div>
  );
}
