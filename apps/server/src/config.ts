export const config = {
  port: Number(process.env.PORT ?? 8787),
  model: process.env.BATON_MODEL ?? "claude-sonnet-5-5",
  driverIdleMs: Number(process.env.DRIVER_IDLE_SECONDS ?? 60) * 1000,
};

export const COLORS = ["#e4572e", "#29335c", "#f3a712", "#669bbc", "#7b2cbf", "#2a9d8f", "#d62828"];
