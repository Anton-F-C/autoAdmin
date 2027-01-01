'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TableContainer from '@mui/material/TableContainer';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';
import { DashboardContent } from 'src/layouts/dashboard';
import { Source, Layer } from 'react-map-gl/maplibre';
import { GrowthCharts } from 'src/sections/analytics/growth-charts';
import { coveragePolygon } from 'src/utils/analytics/coverage';
import { Map, MapControls, MapMarker, MapPopup } from 'src/components/map';
import { useAuthContext } from 'src/auth/hooks';
import { hasPermission, PERMISSIONS } from 'src/auth/roles';
import { supabase } from 'src/lib/supabase';

const titles = { overview: 'Mechanics overview', map: 'Mechanic service coverage', roster: 'Mechanic roster', chat: 'Team chat' };
const date = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : '—';
const label = value => value === true ? 'Available' : value === false ? 'Unavailable' : 'Unknown';
const get = async ([url, userId]) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw new Error('Sign in again to continue.');
  const response = await fetch(url, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Unable to load mechanics.');
  return body;
};

export function MechanicsView({ mode }) {
  const { user } = useAuthContext();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const [coverageFilter, setCoverageFilter] = useState('available');
  const [sort, setSort] = useState('name');
  const [draft, setDraft] = useState('');
  const { data, error, isLoading, mutate } = useSWR(user?.id && mode !== 'chat' ? ['/api/mechanics/records', user.id, user.role] : null, get, { refreshInterval: mode === 'map' ? 15000 : 60000, revalidateOnFocus: true });
  const rows = useMemo(() => data?.records ?? [], [data]);
  const ready = data?.available === true && !error;
  const filtered = rows.filter(r => `${r.name} ${r.specialty ?? ''}`.toLowerCase().includes(query.toLowerCase()) && (status === 'all' || label(r.available) === status)).sort((a,b)=>sort==='rating'?(b.rating??-1)-(a.rating??-1):sort==='rating-low'?(a.rating??Infinity)-(b.rating??Infinity):sort==='oldest'?Date.parse(a.createdAt)-Date.parse(b.createdAt):sort==='newest'?Date.parse(b.createdAt)-Date.parse(a.createdAt):a.name.localeCompare(b.name));
  const coverageRows = ready ? rows.filter(r => r.approvalStatus === 'approved' && (coverageFilter === 'all' || r.available)) : [];
  const pins = coverageRows.filter(r => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));
  const features = pins.flatMap(r => {
    const geometry = coveragePolygon(r.latitude,r.longitude,r.radiusKm);
    return geometry ? [{type:'Feature',id:r.id,properties:{available:r.available},geometry}] : [];
  });
  const coverage = {type:'FeatureCollection',features};
  const activePin = pins.find(r => r.id === selected);
  const canSend = hasPermission(user?.role, PERMISSIONS.SEND_MESSAGES);
  const rated = rows.filter(r => typeof r.rating === 'number');
  const availabilityKnown = rows.filter(r => typeof r.available === 'boolean');
  const cards = [['Registered mechanics', ready && data.complete ? rows.length : '—'], ['Available mechanics', ready && data.complete && availabilityKnown.length === rows.length ? rows.filter(r => r.available).length : '—'], ['Average mechanic rating', ready && data.complete && rated.length ? (rated.reduce((a,r)=>a+r.rating,0)/rated.length).toFixed(1) : '—'], ['Approved coverage bases', ready && data.complete ? rows.filter(r=>r.approvalStatus==='approved' && Number.isFinite(r.latitude) && Number.isFinite(r.longitude)).length : '—']];
  return <DashboardContent maxWidth="xl"><Stack spacing={3}>
    <Stack direction="row" sx={{justifyContent:"space-between",alignItems:"center",gap:2}}><Box><Typography variant="h4">{titles[mode]}</Typography><Typography color="text.secondary">Manage FitaFaal’s mechanic network.</Typography></Box>{mode !== 'chat' && <Button variant="outlined" sx={{flexShrink:0}} onClick={() => mutate()} disabled={isLoading}>Refresh</Button>}</Stack>
    {isLoading && <LinearProgress />}
    {error && <Alert severity="error">{error.message}</Alert>}
    {mode !== 'chat' && !error && data && !ready && <Alert severity="info">{data.message}</Alert>}
    {ready && !data.complete && <Alert severity="warning">Showing a limited result set; totals are unavailable.</Alert>}
    {mode === 'overview' && <><Grid container spacing={3}>{cards.map(([title,value])=><Grid key={title} size={{xs:12,sm:6,lg:3}}><Card><CardContent><Typography color="text.secondary">{title}</Typography><Typography variant="h3" sx={{mt:1}}>{value}</Typography></CardContent></Card></Grid>)}</Grid><GrowthCharts scope="mechanics"/></>}
    {mode === 'roster' && <Card><CardContent><Stack direction={{xs:'column',sm:'row'}} spacing={2}><TextField fullWidth label="Search name or specialty" value={query} onChange={e=>setQuery(e.target.value)}/><TextField select label="Availability" value={status} onChange={e=>setStatus(e.target.value)} sx={{minWidth:180}}>{['all','Available','Unavailable','Unknown'].map(v=><MenuItem key={v} value={v}>{v==='all'?'All statuses':v}</MenuItem>)}</TextField><TextField select label="Sort by" value={sort} onChange={e=>setSort(e.target.value)} sx={{minWidth:175}}>{[['name','Name A–Z'],['rating','Rating high to low'],['rating-low','Rating low to high'],['oldest','Longest on platform'],['newest','Newest first']].map(([v,l])=><MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField></Stack></CardContent><TableContainer><Table><TableHead><TableRow>{['Mechanic','Specialty','Rating','Approval','Availability','Completed events','Joined'].map(v=><TableCell key={v}>{v}</TableCell>)}</TableRow></TableHead><TableBody>{ready && filtered.map(r=><TableRow key={r.id}><TableCell><Stack direction="row" spacing={1} alignItems="center"><Avatar src={r.avatar} alt={r.name}>{r.name?.[0]}</Avatar><Typography variant="subtitle2">{r.name}</Typography></Stack></TableCell><TableCell>{r.specialty || '—'}</TableCell><TableCell>{r.rating == null?'Unrated':r.rating.toFixed(1)}</TableCell><TableCell>{r.approvalStatus || '—'}</TableCell><TableCell><Chip size="small" label={label(r.available)} color={r.available===true?'success':'default'}/></TableCell><TableCell>{r.completedCount ?? '—'}</TableCell><TableCell>{date(r.createdAt)}</TableCell></TableRow>)}{(!ready || !filtered.length) && <TableRow><TableCell colSpan={7} align="center">{ready?'No matching mechanics':'Mechanic records unavailable'}</TableCell></TableRow>}</TableBody></Table></TableContainer></Card>}
    {mode === 'map' && <>
      <Alert severity="info">Circles illustrate configured service radii around approved mechanics’ registered bases. Availability refreshes every 15 seconds; these are not live GPS positions or guaranteed travel areas.</Alert>
      <Stack direction={{xs:'column',sm:'row'}} gap={2} alignItems={{sm:'center'}}>
        <TextField select size="small" label="Coverage" value={coverageFilter} onChange={e=>{setCoverageFilter(e.target.value);setSelected(null);}} sx={{minWidth:205}}>
          <MenuItem value="available">Available mechanics</MenuItem><MenuItem value="all">All approved mechanics</MenuItem>
        </TextField>
        <Chip label="Available coverage" color="success" variant="outlined"/><Chip label="Unavailable coverage" variant="outlined"/>
      </Stack>
      <Grid container spacing={3}>
        <Grid size={{xs:12,lg:8}}><Card><Map initialViewState={{latitude:13.45,longitude:-15.5,zoom:7}} sx={{height:520}}>
          <MapControls hideGeolocate/>
          <Source id="mechanic-coverage" type="geojson" data={coverage}>
            <Layer id="coverage-fill" type="fill" paint={{'fill-color':['case',['get','available'],'#16a56d','#888888'],'fill-opacity':0.16}}/>
            <Layer id="coverage-outline" type="line" paint={{'line-color':['case',['get','available'],'#16855c','#888888'],'line-width':2,'line-opacity':0.75}}/>
          </Source>
          {pins.map(r=><MapMarker key={r.id} latitude={r.latitude} longitude={r.longitude} sx={{color:r.available?'success.main':'text.disabled'}} onClick={e=>{e.originalEvent.stopPropagation();setSelected(r.id);}}/>)}
          {activePin && <MapPopup latitude={activePin.latitude} longitude={activePin.longitude} onClose={()=>setSelected(null)}>
            <Typography variant="subtitle2">{activePin.name}</Typography>
            <Typography variant="caption" component="div">{activePin.specialty || 'Specialty not recorded'}</Typography>
            <Typography variant="caption" component="div">{label(activePin.available)} · {features.some(f=>f.id===activePin.id)?activePin.radiusKm+' km radius':'Radius not configured'}</Typography>
          </MapPopup>}
        </Map></Card></Grid>
        <Grid size={{xs:12,lg:4}}><Card><CardContent><Typography variant="h6">Coverage directory</Typography>
          <Typography color="text.secondary" variant="body2">{ready?pins.length:'—'} mapped bases · {ready?features.length:'—'} configured radii</Typography>
          <Stack spacing={2} sx={{mt:2}}>{coverageRows.map(r=><Button key={r.id} variant={selected===r.id?'outlined':'text'} disabled={!pins.some(p=>p.id===r.id)} onClick={()=>setSelected(r.id)} sx={{justifyContent:'flex-start',textAlign:'left'}}>
            <Box><Typography variant="subtitle2">{r.name}</Typography><Typography variant="caption">{label(r.available)} · {pins.some(p=>p.id===r.id)?(features.some(f=>f.id===r.id)?r.radiusKm+' km coverage':'No radius configured'):'No valid base coordinates'}</Typography></Box>
          </Button>)}
          {!coverageRows.length && <Typography color="text.secondary">{ready?'No approved mechanics match this filter.':'Coverage data unavailable.'}</Typography>}</Stack>
        </CardContent></Card></Grid>
      </Grid>
    </>}
    {mode === 'chat' && <><Alert severity="info">Customer-facing sender: FitaFaal Support. Messaging remains disabled until conversation membership and mobile sender rendering are verified.</Alert><Grid container spacing={3}><Grid size={{xs:12,md:4}}><Card sx={{minHeight:420}}><CardContent><Typography variant="h6">Conversations</Typography><Typography color="text.secondary" sx={{mt:2}}>No connected conversations.</Typography></CardContent></Card></Grid><Grid size={{xs:12,md:8}}><Card><CardContent><Stack spacing={2}><Typography variant="h6">Mechanic team chat</Typography><Box sx={{minHeight:300,display:'grid',placeItems:'center'}}><Typography color="text.secondary">Select a conversation once messaging is connected.</Typography></Box><TextField multiline minRows={2} label="Message draft (local only)" value={draft} onChange={e=>setDraft(e.target.value)} disabled={!canSend}/><Button variant="contained" disabled>Send message</Button>{!canSend && <Typography variant="caption">Your role does not permit sending messages.</Typography>}</Stack></CardContent></Card></Grid></Grid></>}
  </Stack></DashboardContent>;
}
