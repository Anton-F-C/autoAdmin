'use client';

import { mergeClasses } from 'minimal-shared/utils';
import Link from '@mui/material/Link';
import Box from '@mui/material/Box';
import { RouterLink } from 'src/routes/components';
import { logoClasses } from './classes';

export function Logo({ sx, disabled, className, href = '/', isSingle = true, ...other }) {
  return (
    <Link
      component={disabled ? 'span' : RouterLink}
      {...(!disabled && { href, 'aria-label': 'FitaFaal — Home' })}
      underline="none"
      className={mergeClasses([logoClasses.root, className])}
      sx={[
        { width: isSingle ? 56 : 102, height: 56, flexShrink: 0, display: 'inline-flex',
          alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 1.5,
          ...(disabled && { pointerEvents: 'none' }) },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...other}
    >
      <Box component="img" src="/logo/fitafaal-app-icon.webp" alt="FitaFaal" sx={{
        width: 1, height: 1, objectFit: 'contain', display: 'block',
      }} />
    </Link>
  );
}
