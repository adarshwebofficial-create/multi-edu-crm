"use client";
import React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

interface RevenueChartProps {
  data?: { month: string; revenue: number; collected?: number; pending?: number }[];
}

export function RevenueChart({ data }: RevenueChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-full min-h-[180px] text-[var(--color-muted)] text-[13px]">
        No revenue data yet
      </div>
    );
  }

  const labels = data.map((d) => d.month);
  const collected = data.map((d) => d.collected ?? d.revenue ?? 0);
  const pending = data.map((d) => d.pending ?? 0);

  const chartData = {
    labels,
    datasets: [
      {
        label: "Collected",
        data: collected,
        borderColor: "#B6863C",
        backgroundColor: "rgba(182,134,60,0.06)",
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 3,
        pointBackgroundColor: "#B6863C",
        pointBorderColor: "#FCFBF8",
        pointBorderWidth: 2,
        pointHoverRadius: 5,
      },
      {
        label: "Pending",
        data: pending,
        borderColor: "#B3432D",
        backgroundColor: "rgba(179,67,45,0.05)",
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 3,
        pointBackgroundColor: "#B3432D",
        pointBorderColor: "#FCFBF8",
        pointBorderWidth: 2,
        pointHoverRadius: 5,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: "index" as const },
    plugins: {
      legend: {
        display: true,
        position: "top" as const,
        align: "end" as const,
        labels: {
          usePointStyle: true,
          pointStyle: "circle",
          boxWidth: 6,
          boxHeight: 6,
          font: { family: "var(--font-ibm-plex-mono), monospace", size: 11 },
          color: "#5C5F6B",
          padding: 16,
        },
      },
      tooltip: {
        backgroundColor: "#14171F",
        titleColor: "#C8C4BB",
        bodyColor: "#F7F4EE",
        borderColor: "#262A35",
        borderWidth: 1,
        padding: 10,
        titleFont: { family: "var(--font-montserrat), sans-serif", size: 11 },
        bodyFont: { family: "var(--font-ibm-plex-mono), monospace", size: 12 },
        callbacks: {
          label: (context: any) => {
            const val = context.parsed.y;
            const formatted = val >= 100000
              ? `₹${(val / 100000).toFixed(1)}L`
              : `₹${(val / 1000).toFixed(0)}K`;
            return ` ${context.dataset.label}: ${formatted}`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: "#8A8D98",
          font: { family: "var(--font-montserrat), sans-serif", size: 11 },
        },
      },
      y: {
        grid: { color: "rgba(230,225,214,0.6)", lineWidth: 1 },
        border: { display: false, dash: [4, 4] },
        ticks: {
          color: "#8A8D98",
          font: { family: "var(--font-ibm-plex-mono), monospace", size: 10 },
          callback: (value: any) =>
            value >= 100000 ? `₹${(value / 100000).toFixed(0)}L` : `₹${(value / 1000).toFixed(0)}K`,
        },
      },
    },
  };

  return (
    <div style={{ height: "220px" }}>
      <Line data={chartData} options={options} />
    </div>
  );
}
