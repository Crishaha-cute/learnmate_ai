import { TeacherPerformanceView } from "../components/TeacherPerformanceView";

export function TeacherPerformancePage() {
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <p>Teacher Portal</p>
          <h1>Student Performance</h1>
        </div>
      </div>
      <TeacherPerformanceView />
    </div>
  );
}
