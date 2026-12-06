import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Slide,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
// Icons
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import CloseIcon from "@mui/icons-material/Close";

const Transition = React.forwardRef(function Transition(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

const emptyForm = {
  username: "",
  password: "",
  confirmPassword: "",
  first_name: "",
  last_name: "",
  email: "",
  role: "admin",
  can_add: false,
  can_edit: false,
  can_delete: false,
  can_promote: false,
  can_demote: false,
  file: null,
};

const toBoolean = (value) =>
  value === true ||
  value === 1 ||
  ["1", "true"].includes(String(value).toLowerCase());

const EMAIL_REGEX =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

const validateEmail = (value) => {
  const trimmed = String(value || "").trim();
  if (!trimmed) return "Email address is required.";
  if (/\s/.test(trimmed)) return "Email address cannot contain spaces.";
  if (trimmed.length > 254) return "Email address is too long.";
  const [localPart] = trimmed.split("@");
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return "Please enter a valid email address (e.g., name@example.com).";
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return "Please enter a valid email address (e.g., name@example.com).";
  }
  return "";
};

export default function AdminForm({
  open,
  handleClose,
  onSubmit,
  selectedAdmin,
}) {
  const theme = useTheme();
  const isEditMode = Boolean(selectedAdmin);
  const [formData, setFormData] = useState(emptyForm);
  const [emailTouched, setEmailTouched] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormData({
      ...emptyForm,
      username: selectedAdmin?.username || "",
      first_name: selectedAdmin?.first_name || "",
      last_name: selectedAdmin?.last_name || "",
      email: selectedAdmin?.email || "",
      role: selectedAdmin?.role || emptyForm.role,
      can_add: toBoolean(selectedAdmin?.can_add),
      can_edit: toBoolean(selectedAdmin?.can_edit),
      can_delete: toBoolean(selectedAdmin?.can_delete),
      can_promote: toBoolean(selectedAdmin?.can_promote),
      can_demote: toBoolean(selectedAdmin?.can_demote),
    });
    setEmailTouched(false);
    setError("");
  }, [open, selectedAdmin]);

  const handleChange = (event) => {
    const { name, value, checked, type } = event.target;
    if (name === "role") {
      const permissions = {
        "super admin": {
          can_add: true,
          can_edit: true,
          can_delete: true,
          can_promote: true,
          can_demote: true,
        },
        admin: {
          can_add: true,
          can_edit: true,
          can_delete: true,
          can_promote: false,
          can_demote: false,
        },
        moderator: {
          can_add: true,
          can_edit: true,
          can_delete: false,
          can_promote: false,
          can_demote: false,
        },
        customize: {
          can_add: false,
          can_edit: false,
          can_delete: false,
          can_promote: false,
          can_demote: false,
        },
      }[value];
      setFormData((current) => ({ ...current, role: value, ...permissions }));
      setError("");
      return;
    }
    setFormData((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
    setError("");
  };

  const emailError = emailTouched ? validateEmail(formData.email) : "";

  const handleSubmit = async () => {
    setEmailTouched(true);
    if (
      ["username", "first_name", "last_name", "email"].some(
        (field) => !formData[field].trim(),
      )
    ) {
      setError("Please fill in all required fields.");
      return;
    }
    const emailValidationError = validateEmail(formData.email);
    if (emailValidationError) {
      setError(emailValidationError);
      return;
    }
    if (!isEditMode && !formData.password.trim()) {
      setError("Password is required when creating an account.");
      return;
    }
    if (formData.password || formData.confirmPassword) {
      if (formData.password.length < 6) {
        setError("Password must be at least 6 characters long.");
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      await onSubmit({
        ...formData,
        email: formData.email.trim(),
        password: formData.password.trim(),
      });
      handleClose();
    } catch (submitError) {
      setError(submitError.message || "Unable to save admin account.");
    } finally {
      setLoading(false);
    }
  };

  const currentRole = localStorage.getItem("admin_role")?.toLowerCase();
  const canAssignSuperAdmin = currentRole === "super admin";
  const fixedRole = formData.role?.toLowerCase() !== "customize";

  // Define which roles current user can assign (hierarchy)
  const creatableRoles = {
    "super admin": ["admin", "moderator", "customize"],
    admin: ["moderator", "customize"],
    moderator: ["customize"],
    customize: ["customize"],
  };

  const currentUserCanAdd = localStorage.getItem("admin_can_add") === "1";
  const allowedRoles = creatableRoles[currentRole] || [];

  // For editing mode, show current role; for create mode, filter based on permissions
  const availableRoles = [];
  if (allowedRoles.includes("admin")) availableRoles.push("admin");
  if (allowedRoles.includes("super admin") && canAssignSuperAdmin)
    availableRoles.push("super admin");
  if (allowedRoles.includes("moderator")) availableRoles.push("moderator");
  if (allowedRoles.includes("customize")) availableRoles.push("customize");

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      TransitionComponent={Transition}
      keepMounted
      PaperProps={{
        sx: {
          width: "min(100% - 24px, 470px)",
          maxWidth: "470px",
          borderRadius: 3,
          overflow: "hidden",
          backgroundColor: theme.palette.background.paper,
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          px: 2.5,
          py: 1.75,
          color: theme.palette.text.primary,
          fontSize: 16,
          fontWeight: 700,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <AdminPanelSettingsOutlinedIcon
          sx={{ color: "#ef3340", fontSize: 20 }}
        />
        {isEditMode ? "Manage Admin Access" : "Create Admin Account"}
        <Button
          aria-label="Close admin information"
          onClick={handleClose}
          sx={{
            minWidth: 28,
            width: 28,
            height: 28,
            ml: "auto",
            p: 0,
            color: theme.palette.text.secondary,
          }}
        >
          <CloseIcon sx={{ fontSize: 18 }} />
        </Button>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              gap: 2,
            }}
          >
            <TextField
              label="First Name"
              name="first_name"
              autoComplete="given-name"
              value={formData.first_name}
              onChange={handleChange}
              disabled={loading}
              required
            />
            <TextField
              label="Last Name"
              name="last_name"
              autoComplete="family-name"
              value={formData.last_name}
              onChange={handleChange}
              disabled={loading}
              required
            />
          </Box>
          <TextField
            label="Username"
            name="username"
            autoComplete="username"
            value={formData.username}
            onChange={handleChange}
            disabled={loading || isEditMode}
            required
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={formData.email}
            onChange={handleChange}
            onBlur={() => setEmailTouched(true)}
            error={Boolean(emailError)}
            helperText={emailError}
            disabled={loading}
            required
          />
          <FormControl fullWidth disabled={loading}>
            <InputLabel>Account Type</InputLabel>
            <Select
              name="role"
              value={formData.role}
              label="Account Type"
              onChange={handleChange}
            >
              {availableRoles.includes("admin") && (
                <MenuItem value="admin">Admin</MenuItem>
              )}
              {availableRoles.includes("super admin") && (
                <MenuItem value="super admin">Super Admin</MenuItem>
              )}
              {availableRoles.includes("moderator") && (
                <MenuItem value="moderator">Moderator</MenuItem>
              )}
              {availableRoles.includes("customize") && (
                <MenuItem value="customize">Customize</MenuItem>
              )}
            </Select>
          </FormControl>
          <Box
            sx={{
              bgcolor: "action.hover",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
              p: 2,
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: "bold", mb: 1 }}>
              Account Permissions
            </Typography>
            <Box sx={{ display: "flex", flexDirection: "column" }}>
              <FormControlLabel
                control={
                  <Checkbox
                    name="can_add"
                    checked={formData.can_add}
                    onChange={handleChange}
                    disabled={loading || fixedRole}
                  />
                }
                label="Can Add"
              />
              <FormControlLabel
                control={
                  <Checkbox
                    name="can_edit"
                    checked={formData.can_edit}
                    onChange={handleChange}
                    disabled={loading || fixedRole}
                  />
                }
                label="Can Edit"
              />
              <FormControlLabel
                control={
                  <Checkbox
                    name="can_delete"
                    checked={formData.can_delete}
                    onChange={handleChange}
                    disabled={loading || fixedRole}
                  />
                }
                label="Can Delete"
              />
              {canAssignSuperAdmin &&
                formData.role?.toLowerCase() === "super admin" && (
                  <>
                    <FormControlLabel
                      control={
                        <Checkbox
                          name="can_promote"
                          checked={formData.can_promote}
                          onChange={handleChange}
                          disabled={loading}
                        />
                      }
                      label="Can Promote"
                    />
                    <FormControlLabel
                      control={
                        <Checkbox
                          name="can_demote"
                          checked={formData.can_demote}
                          onChange={handleChange}
                          disabled={loading}
                        />
                      }
                      label="Can Demote"
                    />
                  </>
                )}
            </Box>
          </Box>
          <TextField
            type="password"
            label="Password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            disabled={loading}
            required={!isEditMode}
            helperText={
              isEditMode
                ? "Optional. Leave empty to keep the current password."
                : "Minimum 6 characters."
            }
          />
          <TextField
            type="password"
            label="Confirm Password"
            name="confirmPassword"
            value={formData.confirmPassword}
            onChange={handleChange}
            disabled={loading}
            required={!isEditMode}
          />
          <Button component="label" variant="outlined" disabled={loading}>
            {formData.file
              ? formData.file.name
              : "Choose profile image (optional)"}
            <input
              hidden
              type="file"
              accept="image/*"
              onChange={(event) =>
                setFormData((current) => ({
                  ...current,
                  file: event.target.files?.[0] || null,
                }))
              }
            />
          </Button>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={handleClose} color="text.secondary" disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={loading}
          sx={{
            borderRadius: 1.5,
            px: 2.5,
            textTransform: "none",
            fontWeight: 700,
            color: "#fff",
          }}
        >
          {isEditMode ? "Update Access" : "Create Account"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
