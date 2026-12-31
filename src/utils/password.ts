export const PASSWORD_POLICY_MESSAGE =
  "Password must be at least 6 characters long and include at least one uppercase letter and one lowercase letter.";

export const isStrongPassword = (password: string): boolean => {
  return /^(?=.*[a-z])(?=.*[A-Z]).{6,}$/.test(password);
};
