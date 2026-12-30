'use client';
import { useState } from 'react';
import { Icon } from './icon';
export function PasswordField() {
  const [shown, setShown] = useState(false);
  return <label>Password<span className="reveal"><input name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" required />
    <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)}><Icon name="eye" /></button></span></label>;
}
