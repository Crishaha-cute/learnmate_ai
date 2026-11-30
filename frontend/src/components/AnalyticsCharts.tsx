import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = ["#6d3ceb", "#34d399", "#f59e0b", "#ef4444", "#3b82f6"];

export function TrendLineChart({
  data,
  dataKey = "average_score",
  name = "Average Score (%)",
  xKey = "date",
  emptyText = "No completed quiz data yet.",
}: {
  data: Record<string, unknown>[];
  dataKey?: string;
  name?: string;
  xKey?: string;
  emptyText?: string;
}) {
  if (!data.length) {
    return <p className="storage-note mb-0">{emptyText}</p>;
  }

  return (
    <div style={{ width: "100%", height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#ede9fe" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#64748b" }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
          <Tooltip
            contentStyle={{ borderRadius: 12, borderColor: "#e5def7", fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line
            type="monotone"
            dataKey={dataKey}
            name={name}
            stroke="#6d3ceb"
            strokeWidth={2.5}
            dot={{ r: 4, fill: "#6d3ceb" }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleBarChart({
  data,
  xKey,
  bars,
  unit = "",
  domain,
  emptyText = "No data available yet.",
}: {
  data: Record<string, unknown>[];
  xKey: string;
  bars: { key: string; name: string; color?: string }[];
  unit?: string;
  domain?: [number, number];
  emptyText?: string;
}) {
  if (!data.length) {
    return <p className="storage-note mb-0">{emptyText}</p>;
  }

  return (
    <div style={{ width: "100%", height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#ede9fe" />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#64748b" }} />
          <YAxis domain={domain} allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} unit={unit} />
          <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e5def7", fontSize: 12 }} />
          {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {bars.map((b, idx) => (
            <Bar
              key={b.key}
              dataKey={b.key}
              name={b.name}
              fill={b.color ?? COLORS[idx % COLORS.length]}
              radius={[6, 6, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({
  data,
  colors = ["#10b981", "#f59e0b", "#94a3b8"],
  emptyText = "No data available yet.",
}: {
  data: { name: string; value: number }[];
  colors?: string[];
  emptyText?: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) {
    return <p className="storage-note mb-0">{emptyText}</p>;
  }

  return (
    <div style={{ width: "100%", height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={52}
            outerRadius={80}
            paddingAngle={3}
            isAnimationActive={false}
          >
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={colors[index % colors.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e5def7", fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
