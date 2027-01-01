'use client';

import { useEffect, useState } from 'react';
import { Alert, Avatar, Box, Button, Card, CardContent, Chip, Container, Divider, Stack, TextField, Typography } from '@mui/material';
import { ROLE_LABELS } from 'src/auth/roles';
import { useAuthContext } from 'src/auth/hooks';
import { supabase } from 'src/lib/supabase';
import { paths } from 'src/routes/paths';
import { resetPassword } from 'src/auth/context/supabase';

async function prepareAvatar(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024) throw new Error('Choose a JPEG, PNG or WebP image under 10 MB.');
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to process this image.');
    const edge = Math.min(image.width,image.height);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);
    ctx.drawImage(image,(image.width-edge)/2,(image.height-edge)/2,edge,edge,0,0,256,256);
    return canvas.toDataURL('image/jpeg',0.82);
  } finally {image.close();}
}

export function AdminProfileView() {
  const { user, checkUserSession } = useAuthContext();
  const [phone,setPhone] = useState(user?.adminProfile?.phone || '');
  const [email,setEmail] = useState(user?.email || '');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);

  useEffect(()=>{setPhone(user?.adminProfile?.phone||'');},[user?.id,user?.adminProfile?.phone]);
  useEffect(()=>{setEmail(user?.email||'');},[user?.id,user?.email]);

  async function updateProfile(changes) {
    const { data:{session} } = await supabase.auth.getSession();
    if (!session||session.user.id!==user?.id) throw new Error('Sign in again.');
    const response = await fetch('/api/admin/profile',{method:'PATCH',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(changes)});
    const body = await response.json();
    if (!response.ok) throw new Error(body.error||'Unable to save profile.');
    await checkUserSession();
  }
  async function perform(action,success) {
    if (busy) return;
    setBusy(true);setNotice(null);
    try {await action();setNotice({severity:'success',text:success});}
    catch(e) {setNotice({severity:'error',text:e.message||'Unable to complete this action.'});}
    finally {setBusy(false);}
  }
  async function changeEmail() {
    const next = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) throw new Error('Enter a valid email address.');
    const {error} = await supabase.auth.updateUser({email:next},{emailRedirectTo:window.location.origin+paths.dashboard.adminProfile});
    if (error) throw error;
  }

  return <Container maxWidth="md">
    <Typography variant="h4" sx={{mb:3}}>Profile</Typography>
    <Stack spacing={3}>
      {notice&&<Alert severity={notice.severity} onClose={()=>setNotice(null)}>{notice.text}</Alert>}
      <Card><CardContent><Stack spacing={3}>
        <Stack direction={{xs:'column',sm:'row'}} spacing={3} alignItems={{xs:'center',sm:'flex-start'}}>
          <Avatar src={user?.photoURL} alt={user?.displayName} sx={{width:112,height:112,typography:'h3'}}>{user?.displayName?.[0]?.toUpperCase()}</Avatar>
          <Stack spacing={1} alignItems={{xs:'center',sm:'flex-start'}} sx={{flex:1,minWidth:0}}>
            <Typography variant="h5">{user?.displayName}</Typography>
            <Typography color="text.secondary" sx={{overflowWrap:'anywhere'}}>{user?.email}</Typography>
            <Chip label={ROLE_LABELS[user?.role]??user?.role} color="primary" variant="soft"/>
            <Stack direction="row" gap={1} flexWrap="wrap">
              <Button variant="outlined" component="label" disabled={busy}>
                Upload avatar
                <input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event=>{
                  const file=event.target.files?.[0];event.target.value='';
                  if(file)perform(async()=>updateProfile({avatarUrl:await prepareAvatar(file)}),'Avatar updated.');
                }}/>
              </Button>
              {user?.photoURL&&<Button color="inherit" disabled={busy} onClick={()=>perform(()=>updateProfile({avatarUrl:null}),'Avatar removed.')}>Remove</Button>}
            </Stack>
            <Typography variant="caption" color="text.secondary">JPEG, PNG or WebP · automatically resized.</Typography>
          </Stack>
        </Stack>
        <Divider/>
        <Box><Typography variant="h6" sx={{mb:2}}>Contact information</Typography>
          <Stack direction={{xs:'column',sm:'row'}} spacing={2} alignItems="flex-start">
            <TextField fullWidth label="Phone number" type="tel" value={phone} onChange={e=>setPhone(e.target.value)} helperText="International format, e.g. +220… · contact only; not SMS login."/>
            <Button variant="contained" sx={{flexShrink:0}} disabled={busy||phone===(user?.adminProfile?.phone||'')} onClick={()=>perform(()=>updateProfile({phone:phone.trim()||null}),'Phone number saved.')}>Save phone</Button>
          </Stack>
        </Box>
        <Divider/>
        <Box><Typography variant="h6" sx={{mb:2}}>Account email</Typography>
          <Stack direction={{xs:'column',sm:'row'}} spacing={2} alignItems="flex-start">
            <TextField fullWidth type="email" label="Company email" value={email} onChange={e=>setEmail(e.target.value)} helperText="Your current email remains active until Supabase confirms the change."/>
            <Button variant="outlined" sx={{flexShrink:0}} disabled={busy||!email.trim()||email.trim().toLowerCase()===user?.email?.toLowerCase()} onClick={()=>perform(changeEmail,'Email change requested. Follow the confirmation emails from Supabase.')}>Change email</Button>
          </Stack>
        </Box>
        <Divider/>
        <Box><Typography variant="h6" sx={{mb:1}}>Password recovery</Typography>
          <Typography variant="body2" color="text.secondary" sx={{mb:2}}>Send a secure reset link to your current sign-in email.</Typography>
          <Button variant="outlined" disabled={busy||!user?.email} onClick={()=>perform(()=>resetPassword({email:user.email}),'Password reset requested. Check your inbox and spam folder.')}>Send password reset link</Button>
        </Box>
      </Stack></CardContent></Card>
    </Stack>
  </Container>;
}
