import { useEffect, useState, useCallback } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Slide,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import BackupIcon from "@mui/icons-material/Backup";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import MarkEmailReadOutlinedIcon from "@mui/icons-material/MarkEmailReadOutlined";
import { Helmet } from "react-helmet-async";
import ConnectionErrorPanel from "../../components/admin/ConnectionErrorPanel";
import AdminLoadingPanel from "../../components/admin/AdminLoadingPanel";
import MechanicalReset from "../../components/admin/Mechanicals/MechanicalReset";
import MechanicalBackup from "../../components/admin/Mechanicals/MechanicalBackup";
import MechanicalConfirm from "../../components/admin/Mechanicals/MechanicalConfirm";
import {
  fetchAccountExpirationDate,
  downloadSystemBackup,
  importSystemBackup,
  resetSemesterSellerPasswords,
  saveAccountExpirationDate,
} from "../../api/admin/systemSettingsAPI";
import { verifyPassword } from "../../api/admin/adminAuthenticationAPI";

const getTodayDateValue = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
};

const MAX_BACKUP_SIZE_MB = 2048;

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

export default function Mechanicals() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [expirationDate, setExpirationDate] = useState("");
  const [savedExpirationDate, setSavedExpirationDate] = useState("");
  const [mailerConfigured, setMailerConfigured] = useState(true);
  const [loadingExpiration, setLoadingExpiration] = useState(true);
  const [expirationLoaded, setExpirationLoaded] = useState(false);
  const [savingExpiration, setSavingExpiration] = useState(false);
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [resettingPasswords, setResettingPasswords] = useState(false);
  const [verifyingResetPassword, setVerifyingResetPassword] = useState(false);
  const [verifiedResetPassword, setVerifiedResetPassword] = useState("");
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetPasswordConfirmOpen, setResetPasswordConfirmOpen] =
    useState(false);
  const [expirationError, setExpirationError] = useState("");
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState("success");

  const [creatingBackup, setCreatingBackup] = useState(false);
  const [backupError, setBackupError] = useState("");
  const [backupNotice, setBackupNotice] = useState("");
  const [importingBackup, setImportingBackup] = useState(false);
  const [backupFile, setBackupFile] = useState(null);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupAction, setBackupAction] = useState("");

  const cardSx = {
    width: "100%",
    p: { xs: 2, sm: 2.5, md: 3 },
    borderRadius: 3,
    bgcolor: isDark ? "rgba(30, 41, 59, 0.4)" : "#ffffff",
    border: "1px solid",
    borderColor: isDark
      ? "rgba(255, 255, 255, 0.08)"
      : "rgba(15, 23, 42, 0.08)",
    boxShadow: isDark
      ? "0 4px 20px rgba(0, 0, 0, 0.25)"
      : "0 4px 20px rgba(15, 23, 42, 0.04)",
  };

  const showSnackbar = (message, severity = "success") => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  const closeSnackbar = (event, reason) => {
    if (reason === "clickaway") return;
    setSnackbarOpen(false);
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case "success":
        return "success.light";
      case "error":
        return "error.light";
      default:
        return "primary.light";
    }
  };

  const loadExpiration = useCallback(async () => {
    try {
      setLoadingExpiration(true);
      setExpirationError("");
      const { date, mailerConfigured: hasMailer } =
        await fetchAccountExpirationDate();
      setExpirationDate(date || "");
      setSavedExpirationDate(date || "");
      setMailerConfigured(hasMailer !== false);
      setExpirationLoaded(true);
    } catch (error) {
      setExpirationError(error.message || "Unable to load expiration date.");
    } finally {
      setLoadingExpiration(false);
    }
  }, []);

  useEffect(() => {
    loadExpiration();
  }, [loadExpiration]);

  const handleSaveExpiration = (event) => {
    event.preventDefault();
    if (!expirationDate) {
      showSnackbar("Choose an expiration date.", "error");
      return;
    }
    setSaveConfirmOpen(true);
  };

  const handleConfirmSaveExpiration = async (password) => {
    try {
      setSavingExpiration(true);
      await saveAccountExpirationDate(expirationDate, password);
      setSavedExpirationDate(expirationDate);
      setSaveConfirmOpen(false);
      showSnackbar("Shared expiration date updated successfully.", "success");
    } finally {
      setSavingExpiration(false);
    }
  };

  const handleVerifyResetPassword = async (password) => {
    try {
      setVerifyingResetPassword(true);
      await verifyPassword(password);
      setVerifiedResetPassword(password);
      setResetPasswordConfirmOpen(false);
      setResetConfirmOpen(true);
    } finally {
      setVerifyingResetPassword(false);
    }
  };

  const handleResetSemesterPasswords = async () => {
    try {
      setResettingPasswords(true);
      const result = await resetSemesterSellerPasswords(verifiedResetPassword);
      setResetConfirmOpen(false);
      setVerifiedResetPassword("");
      showSnackbar(
        result?.summary?.mailerConfigured === false
          ? "Seller passwords reset (Gmail not configured)."
          : "Seller passwords reset and Gmail notifications sent.",
        "success",
      );
    } catch (error) {
      showSnackbar(
        error.message || "Unable to reset seller passwords right now.",
        "error",
      );
    } finally {
      setResettingPasswords(false);
    }
  };

  const openExportDialog = () => {
    setBackupError("");
    setBackupNotice("");
    setBackupPassword("");
    setBackupAction("export");
    setImportDialogOpen(true);
  };

  const handleDownloadBackup = async () => {
    if (!backupPassword.trim()) {
      setBackupError("Admin password is required to export backup.");
      return;
    }
    try {
      setCreatingBackup(true);
      setBackupError("");
      setBackupNotice("");
      const { blob, filename } = await downloadSystemBackup(backupPassword);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setBackupNotice("System backup downloaded successfully.");
      setImportDialogOpen(false);
      setBackupPassword("");
      setBackupAction("");
    } catch (error) {
      setBackupError(error.message || "Unable to create backup.");
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleBackupFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_SIZE_MB * 1024 * 1024) {
      setBackupError(
        `Backup file exceeds the ${MAX_BACKUP_SIZE_MB}MB size limit.`,
      );
      event.target.value = "";
      return;
    }
    setBackupFile(file);
    setBackupError("");
    setBackupNotice("");
    setBackupPassword("");
    setBackupAction("import");
    setImportDialogOpen(true);
    event.target.value = "";
  };

  const handleImportBackup = async () => {
    if (!backupFile) {
      setBackupError("Choose a backup ZIP file first.");
      return;
    }
    if (!backupPassword.trim()) {
      setBackupError("Admin password is required to restore backup.");
      return;
    }
    try {
      setImportingBackup(true);
      setBackupError("");
      setBackupNotice("");
      const result = await importSystemBackup(backupFile, backupPassword);
      setBackupNotice(
        result.message || "System backup restored successfully. Reloading...",
      );
      setImportDialogOpen(false);
      setBackupFile(null);
      setBackupPassword("");
      setBackupAction("");
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error) {
      setBackupError(error.message || "Unable to restore backup.");
    } finally {
      setImportingBackup(false);
    }
  };

  if (loadingExpiration && !expirationLoaded) {
    return (
      <AdminLoadingPanel
        title="Mechanicals"
        subtitle="Configure global platform mechanics, automated account lifecycles, and full system backups."
        showMetrics={false}
        showFilters={false}
      />
    );
  }

  if (expirationError && !loadingExpiration && !expirationLoaded) {
    return (
      <Box sx={{ minWidth: 0 }}>
        <Helmet titleTemplate="%s - ArtMatch">
          <title>Mechanicals Unavailable</title>
        </Helmet>
        <ConnectionErrorPanel
          title="Mechanicals Unavailable"
          message={expirationError}
          onRetry={loadExpiration}
        />
      </Box>
    );
  }

  return (
    <Box
      sx={{
        p: { xs: 1.5, sm: 2.5 },
        minHeight: "100vh",
        width: "100%",
        boxSizing: "border-box",
        backgroundColor: theme.palette.background.default,
        color: theme.palette.text.primary,
      }}
    >
      <Helmet titleTemplate="%s - ArtMatch">
        <title>Mechanicals</title>
      </Helmet>

      {/* Standard Admin Header Banner */}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", sm: "flex-start" }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography
            sx={{
              fontSize: { xs: 28, sm: 38 },
              fontWeight: 800,
              lineHeight: 1.1,
              color: "text.primary",
            }}
          >
            Mechanicals
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: 13 }}>
            System maintenance, shared semester reactivation schedules, and
            database disaster recovery.
          </Typography>
        </Box>
      </Stack>

      <Stack spacing={2.5}>
        {/* Reactivation Time Frame Section */}
        <Paper elevation={0} sx={cardSx}>
          <Box
            sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2.5 }}
          >
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                display: "grid",
                placeItems: "center",
                bgcolor: "rgba(239, 51, 64, 0.1)",
                color: "#ef3340",
                flexShrink: 0,
              }}
            >
              <CalendarMonthOutlinedIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  Reactivation Time Frame &amp; Semester Expiration
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Set the shared semester expiration date for student artist
                  accounts across ArtMatch. When expiration starts, seller
                  passwords automatically reset to their uppercase last names
                  and login instructions are emailed to their Gmail addresses.
                </Typography>
              </Box>
            </Box>

            <Box component="form" onSubmit={handleSaveExpiration} noValidate>
              <Box
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  alignItems: { xs: "stretch", sm: "center" },
                  gap: 2,
                  justifyContent: "space-between",
                }}
              >
                <TextField
                  label="Shared Expiration Date"
                  type="date"
                  size="small"
                  value={expirationDate}
                  onChange={(e) => setExpirationDate(e.target.value)}
                  slotProps={{
                    htmlInput: { min: getTodayDateValue() },
                    inputLabel: { shrink: true },
                  }}
                  helperText="Accounts remain active through this date"
                  disabled={loadingExpiration || savingExpiration || resettingPasswords}
                  sx={{ minWidth: 260 }}
                />
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1.25}
                  alignItems={{ xs: "stretch", sm: "center" }}
                >
                  <Button
                    type="button"
                    variant="outlined"
                    color="error"
                    startIcon={
                      resettingPasswords ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <MarkEmailReadOutlinedIcon />
                      )
                    }
                    onClick={() => {
                      setVerifiedResetPassword("");
                      setResetPasswordConfirmOpen(true);
                    }}
                    disabled={
                      loadingExpiration || savingExpiration || resettingPasswords
                    }
                    sx={{
                      borderRadius: 2,
                      px: 2.25,
                      py: 1,
                      textTransform: "none",
                      fontWeight: 700,
                    }}
                  >
                    {resettingPasswords
                      ? "Resetting & Emailing..."
                      : "Reset Passwords & Notify via Gmail"}
                  </Button>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={
                      loadingExpiration || savingExpiration || resettingPasswords
                    }
                    sx={{
                      borderRadius: 2,
                      px: 3,
                      py: 1,
                      bgcolor: "#ef3340",
                      color: "#fff",
                      textTransform: "none",
                      fontWeight: 700,
                    }}
                  >
                    {savingExpiration ? "Saving..." : "Save Expiration Date"}
                  </Button>
                </Stack>
                {loadingExpiration && (
                  <CircularProgress size={24} sx={{ color: "#ef3340" }} />
                )}
              </Box>

              {!mailerConfigured && (
                <Alert severity="warning" sx={{ mt: 2, borderRadius: 2 }}>
                  Gmail notifications are not yet configured on the server
                  (missing GMAIL_USER / GMAIL_APP_PASSWORD). Passwords will
                  still reset, but emails will not be sent until configured.
                </Alert>
              )}
          </Box>
        </Paper>

        {/* System Backup and Disaster Recovery Section */}
        <Paper elevation={0} sx={cardSx}>
          <Box
            sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2.5 }}
          >
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                display: "grid",
                placeItems: "center",
                bgcolor: "rgba(239, 51, 64, 0.1)",
                color: "#ef3340",
                flexShrink: 0,
              }}
            >
              <BackupIcon sx={{ fontSize: 22 }} />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>
                System Backup &amp; Disaster Recovery
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Generate an encrypted full-system snapshot (database + uploads)
                or restore from an existing backup archive
              </Typography>
            </Box>
          </Box>

          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              alignItems: { xs: "stretch", sm: "center" },
              gap: 2,
              justifyContent: "space-between",
            }}
          >
            <Button
              variant="outlined"
              onClick={openExportDialog}
              disabled={creatingBackup}
              startIcon={
                creatingBackup ? (
                  <CircularProgress size={16} />
                ) : (
                  <CloudDownloadOutlinedIcon />
                )
              }
              sx={{
                borderRadius: 2,
                px: 2.5,
                py: 1,
                textTransform: "none",
                fontWeight: 700,
                borderColor: isDark
                  ? "rgba(255,255,255,0.2)"
                  : "rgba(15,23,42,0.2)",
                color: "text.primary",
                "&:hover": { borderColor: "#ef3340", color: "#ef3340" },
              }}
            >
              {creatingBackup
                ? "Preparing Archive..."
                : "Download System Backup (ZIP)"}
            </Button>

            <Button
              component="label"
              variant="outlined"
              color="error"
              disabled={importingBackup}
              startIcon={
                importingBackup ? (
                  <CircularProgress size={16} />
                ) : (
                  <UploadFileRoundedIcon />
                )
              }
              sx={{
                borderRadius: 2,
                px: 2.5,
                py: 1,
                textTransform: "none",
                fontWeight: 700,
              }}
            >
              {importingBackup
                ? "Restoring Archive..."
                : "Import System Backup"}
              <input
                type="file"
                accept=".zip,application/zip"
                hidden
                onChange={handleBackupFileChange}
              />
            </Button>
          </Box>

          {backupError && (
            <Alert severity="error" sx={{ mt: 2.5, borderRadius: 2 }}>
              {backupError}
            </Alert>
          )}
          {backupNotice && (
            <Alert severity="success" sx={{ mt: 2.5, borderRadius: 2 }}>
              {backupNotice}
            </Alert>
          )}
        </Paper>
      </Stack>

      {/* Expiration Date Update Confirmation Dialog */}
      <MechanicalConfirm
        open={saveConfirmOpen}
        handleClose={() => setSaveConfirmOpen(false)}
        onConfirm={handleConfirmSaveExpiration}
        currentDate={savedExpirationDate}
        newDate={expirationDate}
        submitting={savingExpiration}
      />

      {/* Step 1: Admin Password Confirmation before Semester Password Reset */}
      <MechanicalConfirm
        open={resetPasswordConfirmOpen}
        handleClose={() => setResetPasswordConfirmOpen(false)}
        onConfirm={handleVerifyResetPassword}
        submitting={verifyingResetPassword}
        message="Enter your current password to continue to resetting all student/seller passwords and sending Gmail notifications."
        helperText="Verify your admin password first before confirming the password reset."
        confirmLabel="Verify & Continue"
        busyLabel="Verifying…"
      />

      {/* Step 2: Semester Password Reset & Gmail Confirmation Dialog */}
      <MechanicalReset
        open={resetConfirmOpen}
        handleClose={() => {
          setResetConfirmOpen(false);
          setVerifiedResetPassword("");
        }}
        onConfirm={handleResetSemesterPasswords}
        loading={resettingPasswords}
      />

      {/* Backup Import / Export Confirmation Dialog */}
      <MechanicalBackup
        open={importDialogOpen}
        handleClose={() => {
          setImportDialogOpen(false);
          setBackupPassword("");
          setBackupAction("");
        }}
        action={backupAction}
        file={backupFile}
        password={backupPassword}
        onPasswordChange={(e) => {
          setBackupPassword(e.target.value);
          setBackupError("");
        }}
        error={backupError}
        loading={creatingBackup || importingBackup}
        onConfirm={
          backupAction === "export" ? handleDownloadBackup : handleImportBackup
        }
      />

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={3000}
        onClose={closeSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        TransitionComponent={SlideTransition}
      >
        <Alert
          onClose={closeSnackbar}
          severity={snackbarSeverity}
          variant="filled"
          sx={{
            width: { xs: 280, sm: 360 },
            minHeight: 48,
            borderRadius: 2,
            boxShadow: "0 10px 28px rgba(15, 23, 42, 0.18)",
            backgroundColor: getSeverityColor(snackbarSeverity),
            color: "#fff",
            alignItems: "center",
            "& .MuiAlert-icon": {
              color: "#fff",
              mr: 1,
            },
            "& .MuiAlert-message": {
              fontWeight: 600,
              fontSize: 14,
              display: "flex",
              alignItems: "center",
            },
            "& .MuiAlert-action": {
              alignItems: "center",
              paddingLeft: 1,
              color: "#fff",
            },
          }}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
