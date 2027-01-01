'use client';

import { useMemo, useState, useCallback } from 'react';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import CardHeader from '@mui/material/CardHeader';
import ToggleButton from '@mui/material/ToggleButton';
import FormControlLabel from '@mui/material/FormControlLabel';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { fCurrency } from 'src/utils/format-number';
import { makeBuckets, localDay } from 'src/utils/analytics/growth';

import { Chart, useChart, ChartSelect } from 'src/components/chart';

// ----------------------------------------------------------------------

const GRANULARITIES = ['Hour', 'Day', 'Week', 'Month', 'Quarter', 'Year'];

function getDefaultCategories(granularity, selectedYear, timeZone) {
  const today = localDay(Date.now(), timeZone);
  const date = granularity === 'Year' || String(selectedYear) === today.slice(0, 4) ? today : `${selectedYear}-12-31`;
  try {
    return makeBuckets({ granularity: granularity.toLowerCase(), date, zone: timeZone }).windows.map(w=>w.label);
  } catch { return []; }
}

// ----------------------------------------------------------------------

export function AppAreaInstalled({ title, subheader, chart, sx, height = 320, currency, unavailable = false, ...other }) {
  const formatMoney = (value) => unavailable ? "—" : currency ? new Intl.NumberFormat("en", { style: "currency", currency }).format(value) : fCurrency(value);
  const currentYear = String(new Date().getFullYear());

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [granularity, setGranularity] = useState('Month');

  const [showRevenue, setShowRevenue] = useState(true);
  const [showRefunds, setShowRefunds] = useState(true);

  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);

  const handleChangeYear = useCallback((newValue) => {
    setSelectedYear(newValue);
  }, []);

  const handleGranularity = useCallback((event, newValue) => {
    if (newValue) {
      setGranularity(newValue);
    }
  }, []);

  const selectedData = useMemo(
    () =>
      chart.series.find(
        (item) =>
          String(item.year) === String(selectedYear) &&
          item.granularity === granularity.toLowerCase()
      ) ?? null,
    [chart.series, selectedYear, granularity]
  );

  const categories = useMemo(() => {
    if (selectedData?.categories?.length) {
      return selectedData.categories;
    }

    return getDefaultCategories(granularity, selectedYear, timeZone);
  }, [selectedData, granularity, selectedYear, timeZone]);

  const revenueData = useMemo(() => {
    if (selectedData?.revenue?.length === categories.length) {
      return selectedData.revenue;
    }

    return categories.map(() => 0);
  }, [selectedData, categories]);

  const refundData = useMemo(() => {
    if (selectedData?.refunds?.length === categories.length) {
      return selectedData.refunds;
    }

    return categories.map(() => 0);
  }, [selectedData, categories]);

  const visibleSeries = useMemo(() => {
    const series = [];

    if (showRevenue) {
      series.push({
        name: 'Gross revenue',
        data: revenueData,
      });
    }

    if (showRefunds) {
      series.push({
        name: 'Refunds',
        data: refundData,
      });
    }

    return series;
  }, [showRevenue, showRefunds, revenueData, refundData]);

  const totalRevenue = revenueData.reduce((sum, value) => sum + value, 0);

  const totalRefunds = refundData.reduce((sum, value) => sum + value, 0);

  const chartOptions = useChart({
    ...chart.options,

    chart: {
      zoom: {
        enabled: false,
      },
      toolbar: {
        show: false,
      },
    },

    stroke: {
      width: 3,
      curve: 'smooth',
    },

    markers: {
      size: 4,
    },

    xaxis: {
      categories,
      labels: {
        rotate: granularity === 'Hour' || granularity === 'Week' ? -45 : 0,
        hideOverlappingLabels: true,
      },
    },

    yaxis: {
      labels: {
        formatter: (value) => formatMoney(value),
      },
    },

    tooltip: {
      x: {
        formatter: (_, options) => {
          const index = options?.dataPointIndex;

          return categories[index] ?? '';
        },
      },
      y: {
        formatter: (value) => formatMoney(value),
      },
    },

    legend: {
      show: false,
    },

    grid: {
      borderColor: 'divider',
    },
  });

  const years = chart.years ?? ['2026'];

  return (
    <Card sx={sx} {...other}>
      <CardHeader
        title={title}
        subheader={subheader}
        action={
          granularity !== 'Year' ? (
            <ChartSelect options={years} value={selectedYear} onChange={handleChangeYear} />
          ) : null
        }
        sx={{ mb: 2 }}
      />

      <Stack spacing={2} sx={{ px: 3 }}>
        <ToggleButtonGroup exclusive size="small" value={granularity} onChange={handleGranularity} sx={{flexWrap:"wrap"}}>
          {GRANULARITIES.map((item) => (
            <ToggleButton key={item} value={item}>
              {item}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={3}
          alignItems={{ sm: 'center' }}
          justifyContent="space-between"
        >
          <Stack direction="row" spacing={4}>
            <Stack>
              <Typography variant="subtitle1">Gross revenue</Typography>

              <Typography variant="h5">{formatMoney(totalRevenue)}</Typography>
            </Stack>

            <Stack>
              <Typography variant="subtitle1">Refunds</Typography>

              <Typography variant="h5">{formatMoney(totalRefunds)}</Typography>
            </Stack>
          </Stack>

          <Stack direction="row" spacing={1}>
            <FormControlLabel
              control={
                <Switch
                  checked={showRevenue}
                  onChange={(event) => setShowRevenue(event.target.checked)}
                />
              }
              label="Revenue"
            />

            <FormControlLabel
              control={
                <Switch
                  checked={showRefunds}
                  onChange={(event) => setShowRefunds(event.target.checked)}
                />
              }
              label="Refunds"
            />
          </Stack>
        </Stack>

        <Typography variant="caption" color="text.secondary">
          Times shown in {timeZone}
        </Typography>
      </Stack>

      <Chart
        key={`${selectedYear}-${granularity}`}
        type="line"
        series={unavailable ? [] : visibleSeries}
        options={chartOptions}
        slotProps={{
          loading: {
            p: 2.5,
          },
        }}
        sx={{
          pl: 1,
          py: 2.5,
          pr: 2.5,
          height,
        }}
      />
    </Card>
  );
}
