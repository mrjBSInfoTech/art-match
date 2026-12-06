import React from "react";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Slide,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
// Icons
import BackupIcon from "@mui/icons-material/Backup";
import CloseIcon from "@mui/icons-material/Close";

const Transition = React.forwardRef(function Transition(props, ref) {
  return (
    <Slide
      direction="up"
      ref={ref}
      {...props}
      timeout={500}
      easing={{
        enter: "cubic-bezier(0.4, 0, 0.2, 1)",
        exit: "ease-out",
      }}
    />
  );
});

function MechanicalBackup({
  open,
  handleClose,
  action,
  file,
  password,
  onPasswordChange,
  error,
  loading = false,
  onConfirm,
}) {
  const theme = useTheme();
  const isExport = action === "export";

  return (
    <Dialog
      open={Boolean(open)}
      onClose={loading ? undefined : handleClose}
      disableRestoreFocus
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
        <BackupIcon sx={{ color: "#ef3340", fontSize: 20 }} />
        {isExport ? "Export System Backup" : "Confirm Backup Restoration"}
        <Button
          aria-label="Close"
          onClick={handleClose}
          disabled={loading}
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

      <DialogContent dividers sx={{ px: 3, py: 2.5 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {isExport
            ? "Confirm your admin master credentials to export a complete system snapshot containing active database collections and uploaded portfolios."
            : "Restoring an archive overwrites existing database state and restores uploaded media. Only proceed with trusted ArtMatch system backups."}
        </Typography>

        {file && (
          <Chip
            label={`Selected File: ${file.name}`}
            size="small"
            sx={{ mb: 2, fontWeight: 600 }}
          />
        )}

        <TextField
          autoFocus
          fullWidth
          required
          type="password"
          label="Admin Master Password"
          value={password}
          onChange={onPasswordChange}
          disabled={loading}
          size="small"
          autoComplete="current-password"
          onKeyDown={(event) => {
            if (event.key === "Enter" && password.trim() && !loading) {
              onConfirm?.();
            }
          }}
        />

        {error && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button
          onClick={handleClose}
          disabled={loading}
          color="inherit"
          sx={{ textTransform: "none", color: "text.secondary" }}
        >
          Cancel
        </Button>
        <Button
          color={isExport ? "primary" : "error"}
          variant="contained"
          onClick={onConfirm}
          disabled={loading || !password.trim()}
          sx={{
            borderRadius: 1.5,
            px: 2.5,
            textTransform: "none",
            fontWeight: 700,
          }}
        >
          {isExport
            ? loading
              ? "Preparing..."
              : "Export Backup"
            : loading
              ? "Restoring..."
              : "Replace & Restore"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default MechanicalBackup;
