export default function CompetitionSectionHeader({ title, children }) {
  return (
    <header className="competition-section-header">
      <h2>{title}</h2>
      {children && <div className="competition-section-actions">{children}</div>}
    </header>
  );
}
