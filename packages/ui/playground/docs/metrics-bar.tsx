import { Metric, MetricLabel, MetricsBar, MetricTrend, MetricValue, Sparkline } from "@openmers/ui"

export default function Example() {
  return (
    <MetricsBar>
      <Metric>
        <MetricLabel>Orders</MetricLabel>
        <MetricValue>128</MetricValue>
        <MetricTrend value={12} />
        <Sparkline data={[4, 7, 5, 9, 12, 11, 14]} />
      </Metric>
      <Metric>
        <MetricLabel>Refunds</MetricLabel>
        <MetricValue>3</MetricValue>
        <MetricTrend value={-40} invert />
      </Metric>
    </MetricsBar>
  )
}
