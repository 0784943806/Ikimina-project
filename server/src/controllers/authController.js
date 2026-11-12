import { registerUser, loginUser, buildSessionProfile, updateProfile, changePassword } from '../services/authService.js';
import { asyncHandler } from '../middleware/validate.js';

export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.body);
  res.status(201).json({ success: true, data: result });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  res.json({ success: true, data: result });
});

export const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { message: 'Signed out. Remove the token from the client.' } });
});

export const me = asyncHandler(async (req, res) => {
  const profile = await buildSessionProfile(req.user);
  res.json({ success: true, data: profile });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await updateProfile(req.user, req.body);
  res.json({ success: true, data: { user } });
});

export const updatePassword = asyncHandler(async (req, res) => {
  await changePassword(req.user, req.body);
  res.json({ success: true, data: { message: 'Password updated successfully.' } });
});
