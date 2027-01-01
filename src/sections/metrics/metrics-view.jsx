'use client';

import useSWR from 'swr';
import { Card, CardContent, Grid, Stack, Typography } from '@mui/material';
import { DashboardContent } from 'src/layouts/dashboard';
import { useAuthContext } from 'src/auth/hooks';
import { GrowthCharts } from 'src/sections/analytics/growth-charts';
import { StoreMetrics } from 'src/sections/analytics/store-metrics';
import { staffFetcher } from 'src/sections/analytics/staff-fetch';

export function MetricsView() {
  const {user} = useAuthContext();
  const {data,error} = useSWR(user?.id?['/api/analytics/health',user.id,user.role]:null,staffFetcher,{refreshInterval:60000});
  return <DashboardContent maxWidth="xl"><Stack spacing={3}>
    <Typography variant="h4">Metrics</Typography>
    <StoreMetrics details/>
    <Typography variant="h6">Platform health · last 30 days</Typography>
    <Grid container spacing={3}>
      {[['Successful authentication events','Authentication telemetry not integrated.'],['Completed webhook events','Verified webhook event log not integrated.'],['Failed webhook events','Verified webhook event log not integrated.']].map(([label,note])=><Grid key={label} size={{xs:12,md:4}}><Card><CardContent><Typography variant="subtitle2">{label}</Typography><Typography variant="h3" sx={{my:1}}>—</Typography><Typography variant="caption" color="text.secondary">{note}</Typography></CardContent></Card></Grid>)}
    </Grid>
    <Typography variant="h6">Push notifications · last 30 days</Typography>
    <Grid container spacing={3}>
      {['pending','sent','received','failed'].map(status=><Grid key={status} size={{xs:6,md:3}}><Card><CardContent><Typography variant="subtitle2" sx={{textTransform:'capitalize'}}>{status}</Typography><Typography variant="h3" sx={{my:1}}>{!error && data?.counts ? data.counts[status].toLocaleString() : '—'}</Typography><Typography variant="caption" color="text.secondary">Current status of notifications created in this period</Typography></CardContent></Card></Grid>)}
    </Grid>
    <GrowthCharts scope="metrics"/>
  </Stack></DashboardContent>;
}
