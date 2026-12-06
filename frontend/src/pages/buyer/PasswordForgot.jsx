import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  IconButton,
  InputAdornment,
  Link,
  Paper,
  Slide,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import Nexus from "../../assets/Nexus.png";
import {
  resetBuyerForgotPassword,
  sendBuyerForgotPasswordOtp,
  verifyBuyerForgotPasswordOtp,
} from "../../api/buyer/buyerAuthenticationAPI";

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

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

const formatCountdown = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 1.5,
    background: "#f4f4f4",
    color: "black",
    height: 52,
    "& fieldset": { borderColor: "rgba(0,0,0,0.14)" },
    "&:hover fieldset": { borderColor: "rgba(0,0,0,0.22)" },
    "&.Mui-focused fieldset": { borderColor: "#d83c3c" },
  },
  "& .MuiFormHelperText-root:not(.Mui-error)": {
    color: "#6b7280",
  },
  "& .MuiIconButton-root": {
    color: "#6b7280",
  },
};

export default function PasswordForgot() {
  const theme = useTheme();
  const navigate = useNavigate();

  const [step, setStep] = useState("otp"); // "otp" | "reset"
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [errorMessage, setErrorMessage] = useState("");
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState("success");

  useEffect(() => {
    if (otpSecondsLeft <= 0) return undefined;
    const timer = window.setInterval(() => {
      setOtpSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpSecondsLeft]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const showSnackbar = (message, severity = "success") => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  const closeSnackbar = (_event, reason) => {
    if (reason === "clickaway") return;
    setSnackbarOpen(false);
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case "error":
        return theme.palette.error.main;
      case "warning":
        return theme.palette.warning.main;
      case "info":
        return theme.palette.info.main;
      default:
        return theme.palette.success.main;
    }
  };

  const emailError = emailTouched ? validateEmail(email) : "";
  const isExpired = otpSent && otpSecondsLeft <= 0;
  const passwordsMismatch =
    Boolean(confirmPassword) && newPassword !== confirmPassword;

  const handleGenerateOtp = async () => {
    setEmailTouched(true);
    const emailValidationError = validateEmail(email);
    if (emailValidationError) {
      setErrorMessage(emailValidationError);
      showSnackbar(emailValidationError, "error");
      return;
    }

    if (sendingOtp || resendCooldown > 0) return;

    setSendingOtp(true);
    setErrorMessage("");
    try {
      const response = await sendBuyerForgotPasswordOtp(email.trim());
      setOtpSent(true);
      setOtp("");
      setOtpSecondsLeft(Number(response?.expiresInSeconds) || 300);
      setResendCooldown(Number(response?.resendCooldownSeconds) || 30);
      showSnackbar(
        response?.message || "Password reset OTP sent to your email.",
        "success",
      );
    } catch (error) {
      const retryAfter = Number(error?.response?.data?.retryAfterSeconds || 0);
      if (retryAfter > 0) {
        setResendCooldown(retryAfter);
      }
      const message =
        error.message || "Unable to send password reset OTP right now.";
      setErrorMessage(message);
      showSnackbar(message, "error");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    if (event) event.preventDefault();
    setEmailTouched(true);

    const emailValidationError = validateEmail(email);
    if (emailValidationError) {
      setErrorMessage(emailValidationError);
      showSnackbar(emailValidationError, "error");
      return;
    }

    if (!otpSent) {
      const msg = "Please click Generate OTP first to receive your code.";
      setErrorMessage(msg);
      showSnackbar(msg, "error");
      return;
    }

    if (otpSecondsLeft <= 0) {
      const msg = "This OTP has expired. Please generate a new OTP.";
      setErrorMessage(msg);
      showSnackbar(msg, "error");
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      const msg = "Please enter the 6-digit OTP sent to your email.";
      setErrorMessage(msg);
      showSnackbar(msg, "error");
      return;
    }

    setVerifyingOtp(true);
    setErrorMessage("");
    try {
      const response = await verifyBuyerForgotPasswordOtp({
        email: email.trim(),
        otp: otp.trim(),
      });
      setResetToken(response.resetToken);
      setStep("reset");
      setNewPassword("");
      setConfirmPassword("");
      showSnackbar(
        response?.message || "OTP verified. You may now change your password.",
        "success",
      );
    } catch (error) {
      const message =
        error.message || "Unable to verify OTP. Please try again.";
      setErrorMessage(message);
      showSnackbar(message, "error");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleUpdatePassword = async (event) => {
    if (event) event.preventDefault();

    if (!newPassword || !confirmPassword) {
      const msg = "Please fill in both password fields.";
      setErrorMessage(msg);
      showSnackbar(msg, "error");
      return;
    }
    if (newPassword.length < 8) {
      const msg = "New password must be at least 8 characters long.";
      setErrorMessage(msg);
      showSnackbar(msg, "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match.";
      setErrorMessage(msg);
      showSnackbar(msg, "error");
      return;
    }

    setUpdatingPassword(true);
    setErrorMessage("");
    try {
      const response = await resetBuyerForgotPassword({
        resetToken,
        newPassword,
      });
      showSnackbar(
        response?.message || "Password updated successfully!",
        "success",
      );
      window.setTimeout(() => {
        navigate("/buyer/login", { replace: true });
      }, 1500);
    } catch (error) {
      const message =
        error.message || "Unable to update your password right now.";
      setErrorMessage(message);
      showSnackbar(message, "error");
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <Container
      maxWidth={false}
      disableGutters
      sx={{
        minHeight: "100vh",
        background: "#f2f1ef",
        px: { xs: 2, md: 4 },
        py: { xs: 2, md: 3 },
      }}
    >
      <Helmet titleTemplate="%s - ArtMatch">
        <title>Forgot Password</title>
      </Helmet>

      <Box
        sx={{
          maxWidth: 1360,
          minHeight: "calc(100vh - 40px)",
          mx: "auto",
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1.08fr 0.92fr" },
          background: "#f2f1ef",
        }}
      >
        {/* Left Showcase Column (matches Login.jsx) */}
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            px: { xs: 2.5, md: 4 },
            pt: { xs: 2, md: 3 },
            pb: { xs: 2.5, md: 3 },
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.1 }}>
            <Box
              component="img"
              src={Nexus}
              alt="Nexus logo"
              sx={{ width: 26, height: 26 }}
            />
            <Typography
              sx={{
                fontSize: "1.05rem",
                fontWeight: 800,
                letterSpacing: 0.6,
                color: "#d43e3e",
                textTransform: "uppercase",
              }}
            >
              Red Nexus
            </Typography>
          </Box>

          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              pt: { xs: 4, md: 2 },
              pb: { xs: 2, md: 1 },
            }}
          >
            <Box
              sx={{
                width: { xs: "100%", sm: 430, md: 420 },
                background: "#f7f7f5",
                borderRadius: 2.5,
                boxShadow: "0 12px 24px rgba(0,0,0,0.08)",
                border: "1px solid rgba(0,0,0,0.06)",
                overflow: "hidden",
              }}
            >
              <Box
                component="img"
                src="https://images.unsplash.com/photo-1460661419201-fd4cecdf8a8b?auto=format&fit=crop&w=900&q=80"
                alt="Art card"
                sx={{
                  display: "block",
                  width: "100%",
                  height: { xs: 240, sm: 300 },
                  objectFit: "cover",
                }}
              />

              <Box
                sx={{
                  px: 2.2,
                  py: 1.7,
                  display: "flex",
                  alignItems: "center",
                  gap: 1.8,
                }}
              >
                <Box sx={{ flex: 1 }}>
                  <Typography
                    sx={{
                      fontSize: "1.05rem",
                      fontWeight: 700,
                      color: "#232323",
                      lineHeight: 1.2,
                    }}
                  >
                    Reborn Petals
                  </Typography>
                  <Typography
                    sx={{
                      mt: 0.3,
                      fontSize: "0.82rem",
                      color: "#6c6c6c",
                      fontWeight: 500,
                    }}
                  >
                    by Wang Yue (Oil Painting Dept.)
                  </Typography>
                </Box>

                <Box sx={{ flex: 0.8 }}>
                  <Typography
                    sx={{
                      fontSize: "1.05rem",
                      fontWeight: 700,
                      color: "#232323",
                      textAlign: "right",
                      lineHeight: 1.2,
                    }}
                  >
                    Structured Silence
                  </Typography>
                  <Typography
                    sx={{
                      mt: 0.3,
                      fontSize: "0.82rem",
                      color: "#6c6c6c",
                      textAlign: "right",
                      fontWeight: 500,
                    }}
                  >
                    by Zhou Jin (Sculpture Dept.)
                  </Typography>
                </Box>
              </Box>
            </Box>
          </Box>

          <Typography
            sx={{
              fontSize: "0.9rem",
              color: "#6a6865",
              fontWeight: 500,
              px: { xs: 1, md: 0 },
            }}
          >
            Central Academy of Fine Arts (CAFA)
          </Typography>
        </Box>

        {/* Right Recovery Column */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            px: { xs: 2.5, md: 5 },
            py: { xs: 3, md: 4 },
          }}
        >
          <Box sx={{ width: "100%", maxWidth: 500 }}>
            <Box sx={{ display: "flex", justifyContent: "center", mb: 1.5 }}>
              <Box
                sx={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  bgcolor:
                    step === "reset"
                      ? "rgba(46, 125, 50, 0.12)"
                      : "rgba(233, 72, 72, 0.12)",
                  color: step === "reset" ? "#2e7d32" : "#d43e3e",
                }}
              >
                {step === "reset" ? (
                  <CheckCircleRoundedIcon sx={{ fontSize: 30 }} />
                ) : (
                  <LockResetRoundedIcon sx={{ fontSize: 30 }} />
                )}
              </Box>
            </Box>

            <Typography
              align="center"
              sx={{
                fontSize: { xs: "1.95rem", md: "2.65rem" },
                fontWeight: 700,
                color: "#222222",
                letterSpacing: "-0.05em",
                mb: 1,
              }}
            >
              {step === "reset" ? "Set New Password" : "Forgot Password"}
            </Typography>

            <Typography
              align="center"
              sx={{
                fontSize: "0.95rem",
                color: "#6d6d6d",
                mb: 3,
              }}
            >
              {step === "reset"
                ? "Your email has been verified. Create a new password for your buyer account."
                : "Enter your registered email address, generate a 5-minute OTP, and verify your code to reset your password."}
            </Typography>

            {step === "otp" ? (
              <Box component="form" onSubmit={handleVerifyOtp} noValidate>
                <Stack spacing={2.2}>
                  <Box>
                    <Typography
                      sx={{
                        fontSize: "0.74rem",
                        letterSpacing: "0.08em",
                        fontWeight: 700,
                        color: "#4b4b4b",
                        textTransform: "uppercase",
                        mb: 1,
                      }}
                    >
                      Registered Email
                    </Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage("");
                        if (otpSent) {
                          setOtpSent(false);
                          setOtp("");
                          setOtpSecondsLeft(0);
                        }
                      }}
                      onBlur={() => setEmailTouched(true)}
                      error={Boolean(emailError)}
                      helperText={emailError}
                      disabled={sendingOtp || verifyingOtp}
                      placeholder="Enter your account email"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <EmailRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                      }}
                      sx={fieldSx}
                    />
                  </Box>

                  <Button
                    type="button"
                    fullWidth
                    variant={otpSent ? "outlined" : "contained"}
                    onClick={handleGenerateOtp}
                    disabled={sendingOtp || verifyingOtp || resendCooldown > 0}
                    startIcon={
                      sendingOtp ? (
                        <CircularProgress size={18} color="inherit" />
                      ) : (
                        <MarkEmailReadRoundedIcon />
                      )
                    }
                    sx={
                      otpSent
                        ? {
                            height: 48,
                            borderRadius: 2,
                            borderColor: "#d43e3e",
                            color: "#d43e3e",
                            bgcolor: "#ffffff",
                            textTransform: "none",
                            fontWeight: 700,
                            "&:hover": {
                              borderColor: "#b82e2e",
                              bgcolor: "rgba(233, 72, 72, 0.05)",
                            },
                          }
                        : {
                            height: 52,
                            borderRadius: 2,
                            bgcolor: "#e94848",
                            color: "#fff",
                            textTransform: "none",
                            fontSize: "1rem",
                            fontWeight: 700,
                            boxShadow: "none",
                            "&:hover": { bgcolor: "#d93b3b" },
                          }
                    }
                  >
                    {sendingOtp
                      ? "Sending OTP..."
                      : resendCooldown > 0
                        ? `Resend OTP in ${resendCooldown}s`
                        : otpSent
                          ? "Generate New OTP"
                          : "Generate OTP"}
                  </Button>

                  {otpSent && (
                    <Alert
                      icon={<TimerOutlinedIcon fontSize="inherit" />}
                      severity={isExpired ? "warning" : "info"}
                      sx={{ borderRadius: 2 }}
                    >
                      {isExpired ? (
                        "This OTP has expired after 5 minutes. Click Generate New OTP to request another code."
                      ) : (
                        <>
                          OTP sent to <strong>{email.trim()}</strong>. Valid for{" "}
                          <strong>{formatCountdown(otpSecondsLeft)}</strong>.
                        </>
                      )}
                    </Alert>
                  )}

                  <Box>
                    <Typography
                      sx={{
                        fontSize: "0.74rem",
                        letterSpacing: "0.08em",
                        fontWeight: 700,
                        color: "#4b4b4b",
                        textTransform: "uppercase",
                        mb: 1,
                      }}
                    >
                      Enter 6-Digit OTP
                    </Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      value={otp}
                      onChange={(e) => {
                        const digitsOnly = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6);
                        setOtp(digitsOnly);
                        if (errorMessage) setErrorMessage("");
                      }}
                      placeholder="000000"
                      disabled={!otpSent || isExpired || verifyingOtp}
                      inputProps={{
                        inputMode: "numeric",
                        maxLength: 6,
                        autoComplete: "one-time-code",
                      }}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <KeyRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                      }}
                      helperText={
                        !otpSent
                          ? "Click Generate OTP above to send a 6-digit code to your email."
                          : "Enter the 6-digit code sent to your inbox."
                      }
                      sx={{
                        "& .MuiOutlinedInput-root": {
                          borderRadius: 1.5,
                          background: "#ffffff",
                          color: "black",
                          height: 54,
                          "& fieldset": { borderColor: "rgba(0,0,0,0.14)" },
                          "&:hover fieldset": {
                            borderColor: "rgba(0,0,0,0.25)",
                          },
                          "&.Mui-focused fieldset": { borderColor: "#d83c3c" },
                        },
                        "& input": {
                          letterSpacing: "0.35em",
                          fontWeight: 700,
                          fontSize: "1.2rem",
                          fontFamily: "monospace",
                        },
                      }}
                    />
                  </Box>

                  {errorMessage && (
                    <Alert severity="error" sx={{ borderRadius: 2 }}>
                      {errorMessage}
                    </Alert>
                  )}

                  <Button
                    type="submit"
                    variant="contained"
                    disabled={
                      !otpSent ||
                      isExpired ||
                      otp.length !== 6 ||
                      verifyingOtp ||
                      sendingOtp
                    }
                    sx={{
                      height: 52,
                      borderRadius: 2,
                      bgcolor: "#e94848",
                      color: "#fff",
                      textTransform: "none",
                      fontSize: "1.02rem",
                      fontWeight: 700,
                      boxShadow: "none",
                      "&:hover": { bgcolor: "#d93b3b" },
                    }}
                  >
                    {verifyingOtp ? (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <CircularProgress size={18} color="inherit" />
                        <span>Verifying OTP...</span>
                      </Stack>
                    ) : (
                      "Verify OTP & Continue"
                    )}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={handleUpdatePassword} noValidate>
                <Stack spacing={2.2}>
                  <Paper
                    elevation={0}
                    sx={{
                      p: 1.75,
                      borderRadius: 2,
                      bgcolor: "#ffffff",
                      border: "1px solid rgba(46, 125, 50, 0.3)",
                      display: "flex",
                      alignItems: "center",
                      gap: 1.25,
                    }}
                  >
                    <CheckCircleRoundedIcon
                      sx={{ color: "#2e7d32", fontSize: 22 }}
                    />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          color: "#2e7d32",
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                        }}
                      >
                        Verified Email
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: "0.92rem",
                          fontWeight: 700,
                          color: "#222222",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {email.trim()}
                      </Typography>
                    </Box>
                  </Paper>

                  <Box>
                    <Typography
                      sx={{
                        fontSize: "0.74rem",
                        letterSpacing: "0.08em",
                        fontWeight: 700,
                        color: "#4b4b4b",
                        textTransform: "uppercase",
                        mb: 1,
                      }}
                    >
                      New Password
                    </Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (errorMessage) setErrorMessage("");
                      }}
                      disabled={updatingPassword}
                      placeholder="Enter a new password (min. 8 characters)"
                      helperText="Must be at least 8 characters long."
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <LockRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              aria-label="Toggle new password visibility"
                              onClick={() =>
                                setShowNewPassword((prev) => !prev)
                              }
                              edge="end"
                              size="small"
                            >
                              {showNewPassword ? (
                                <VisibilityOff />
                              ) : (
                                <Visibility />
                              )}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                      sx={fieldSx}
                    />
                  </Box>

                  <Box>
                    <Typography
                      sx={{
                        fontSize: "0.74rem",
                        letterSpacing: "0.08em",
                        fontWeight: 700,
                        color: "#4b4b4b",
                        textTransform: "uppercase",
                        mb: 1,
                      }}
                    >
                      Confirm New Password
                    </Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (errorMessage) setErrorMessage("");
                      }}
                      disabled={updatingPassword}
                      error={passwordsMismatch}
                      helperText={
                        passwordsMismatch ? "Passwords do not match." : ""
                      }
                      placeholder="Re-enter your new password"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <LockRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              aria-label="Toggle confirm password visibility"
                              onClick={() =>
                                setShowConfirmPassword((prev) => !prev)
                              }
                              edge="end"
                              size="small"
                            >
                              {showConfirmPassword ? (
                                <VisibilityOff />
                              ) : (
                                <Visibility />
                              )}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                      sx={fieldSx}
                    />
                  </Box>

                  {errorMessage && (
                    <Alert severity="error" sx={{ borderRadius: 2 }}>
                      {errorMessage}
                    </Alert>
                  )}

                  <Button
                    type="submit"
                    variant="contained"
                    disabled={
                      updatingPassword ||
                      newPassword.length < 8 ||
                      newPassword !== confirmPassword
                    }
                    sx={{
                      height: 52,
                      borderRadius: 2,
                      bgcolor: "#e94848",
                      color: "#fff",
                      textTransform: "none",
                      fontSize: "1.02rem",
                      fontWeight: 700,
                      boxShadow: "none",
                      "&:hover": { bgcolor: "#d93b3b" },
                    }}
                  >
                    {updatingPassword ? (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <CircularProgress size={18} color="inherit" />
                        <span>Updating Password...</span>
                      </Stack>
                    ) : (
                      "Change Password"
                    )}
                  </Button>
                </Stack>
              </Box>
            )}

            <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
              <Button
                component={RouterLink}
                to="/buyer/login"
                startIcon={<ArrowBackRoundedIcon />}
                sx={{
                  color: "#4b4b4b",
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                Back to Sign In
              </Button>
            </Box>

            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                gap: 2,
                mt: 4,
                fontSize: "0.82rem",
                color: "#7a7a7a",
                flexWrap: "wrap",
              }}
            >
              <Link
                component={RouterLink}
                to="/buyer/terms"
                underline="hover"
                sx={{ color: "#7a7a7a" }}
              >
                Terms of Service
              </Link>
              <Link
                component={RouterLink}
                to="/buyer/privacy-policy"
                underline="hover"
                sx={{ color: "#7a7a7a" }}
              >
                Privacy Policy
              </Link>
              <Typography sx={{ color: "#7a7a7a", fontSize: "inherit" }}>
                Red Nexus © 2026
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={3500}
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
            "& .MuiAlert-icon": { color: "#fff", mr: 1 },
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
    </Container>
  );
}
