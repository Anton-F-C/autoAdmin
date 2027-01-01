'use client';

import useSWR from 'swr';
import Avatar from '@mui/material/Avatar';
import { Card, CardContent, Grid, Stack, Typography } from '@mui/material';
import { DashboardContent } from 'src/layouts/dashboard';
import { useAuthContext } from 'src/auth/hooks';
import { hasPermission, PERMISSIONS } from 'src/auth/roles';
import { GrowthCharts } from 'src/sections/analytics/growth-charts';
import { StoreMetrics } from 'src/sections/analytics/store-metrics';
import { staffFetcher } from 'src/sections/analytics/staff-fetch';
import { AppAreaInstalled } from '../app-area-installed';

export function OverviewAppView() {
  const {user} = useAuthContext();
  const {data,error,isLoading} = useSWR(user?.id?['/api/mechanics/records',user.id,user.role]:null,staffFetcher,{refreshInterval:60000});
  const rated = error ? [] : (data?.records ?? []).filter(r=>r.ratingCount>0 && Number.isFinite(r.rating)).sort((a,b)=>b.rating-a.rating||b.ratingCount-a.ratingCount).slice(0,5);
  const year = new Date().getFullYear();
  return <DashboardContent maxWidth="xl"><Stack spacing={3}>
    <StoreMetrics/>
    <GrowthCharts scope="home"/>
    <Grid container spacing={3}>
      <Grid size={{xs:12,md:hasPermission(user?.role,PERMISSIONS.VIEW_FINANCE)?4:12}}><Card sx={{height:'100%'}}><CardContent>
        <Typography variant="h6" sx={{mb:2}}>Top mechanics</Typography>
        <Stack spacing={2}>{rated.map(r=><Stack key={r.id} direction="row" justifyContent="space-between" gap={1}><Stack direction="row" spacing={1} alignItems="center"><Avatar src={r.avatar} alt={r.name}>{r.name?.[0]}</Avatar><Typography variant="subtitle2">{r.name}</Typography></Stack><Typography variant="body2">{r.rating.toFixed(1)} ({r.ratingCount})</Typography></Stack>)}</Stack>
        {!rated.length && <Typography color="text.secondary">{isLoading?'Loading ratings…':error?'Ratings unavailable.':'No recorded mechanic ratings yet.'}</Typography>}
      </CardContent></Card></Grid>
      {hasPermission(user?.role,PERMISSIONS.VIEW_FINANCE) && <Grid size={{xs:12,md:8}}>
        <AppAreaInstalled title="Revenue overview" subheader="Gross revenue vs refunds · awaiting verified financial data" currency="GMD" unavailable chart={{years:Array.from({length:Math.max(1,year-2026+1)},(_,i)=>String(2026+i)),series:[]}}/>
      </Grid>}
    </Grid>
  </Stack></DashboardContent>;
}
