import "./DashboardSkeleton.css";

export function DashboardSkeleton() {
  return <div className="dashboard-skeleton" aria-hidden="true">
    <div className="dashboard-skeleton-sidebar"><i /><i /><i /><i /><i /></div>
    <div className="dashboard-skeleton-main">
      <div className="dashboard-skeleton-top"><i /><i /></div>
      <div className="dashboard-skeleton-welcome"><i /><i /></div>
      <div className="dashboard-skeleton-stats"><i /><i /><i /></div>
      <div className="dashboard-skeleton-content"><i /><i /></div>
    </div>
  </div>;
}
