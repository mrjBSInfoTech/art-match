import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Container,
  InputAdornment,
  Link,
  Paper,
  Slide,
  Snackbar,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import Nexus from "../../assets/Nexus.png";
import {
  resetAccountPassword,
  sendAccountPasswordResetOtp,
  verifyAccountPasswordResetOtp,
} from "../../api/authenticationAPI";

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

export default function PasswordForgot() {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [step, setStep] = useState("details");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState("success");

  useEffect(() => {
    if (otpSecondsLeft <= 0) return undefined;
    const timer = window.setInterval(() => {
      setOtpSecondsLeft((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpSecondsLeft]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setResendCooldown((seconds) => Math.max(0, seconds - 1));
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
      case "success":
        return "success.light";
      case "error":
        return "error.light";
      default:
        return "primary.light";
    }
  };

  const handleSendCode = async (event) => {
    event.preventDefault();
    if (!identifier.trim() || !email.trim()) {
      showSnackbar("Enter your username or student number and email.", "error");
      return;
    }

    setLoading(true);
    try {
      const response = await sendAccountPasswordResetOtp({
        identifier: identifier.trim(),
        email: email.trim(),
      });
      setOtp("");
      setOtpSecondsLeft(Number(response.expiresInSeconds) || 300);
      setResendCooldown(Number(response.resendCooldownSeconds) || 30);
      setStep("otp");
      showSnackbar(response.message, "success");
    } catch (error) {
      const retryAfter = Number(error?.response?.data?.retryAfterSeconds || 0);
      if (retryAfter > 0) {
        setResendCooldown(retryAfter);
      }
      showSnackbar(
        error.message || "Unable to send a verification code right now.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      showSnackbar("Enter the 6-digit code sent to your email.", "error");
      return;
    }
    if (otpSecondsLeft <= 0) {
      showSnackbar("This code has expired. Request a new one.", "error");
      return;
    }

    setLoading(true);
    try {
      const response = await verifyAccountPasswordResetOtp({
        identifier: identifier.trim(),
        email: email.trim(),
        otp: otp.trim(),
      });
      setResetToken(response.resetToken);
      setStep("reset");
      showSnackbar(response.message, "success");
    } catch (error) {
      showSnackbar(error.message || "Unable to verify the code.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8 || newPassword.length > 128) {
      showSnackbar("Password must be between 8 and 128 characters.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showSnackbar("Passwords do not match.", "error");
      return;
    }

    setLoading(true);
    try {
      const response = await resetAccountPassword({
        resetToken,
        newPassword,
      });
      showSnackbar(response.message, "success");
      window.setTimeout(
        () => navigate("/admin/login", { replace: true }),
        1200,
      );
    } catch (error) {
      showSnackbar(error.message || "Unable to reset your password.", "error");
    } finally {
      setLoading(false);
    }
  };

  const titles = {
    details: "Forgot Password",
    otp: "Verify Your Email",
    reset: "Set a New Password",
  };
  const stepNumber = { details: 1, otp: 2, reset: 3 }[step];
  const fieldSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: "10px",
      backgroundColor: "#f8f9fa",
      color: "#1f2937",
      "& .MuiInputBase-input": {
        color: "#1f2937",
      },
      "& .MuiInputBase-input::placeholder": {
        color: "#6b7280",
        opacity: 1,
      },
      "& .MuiOutlinedInput-notchedOutline": {
        borderColor: "#e0e0e0",
      },
      "&:hover .MuiOutlinedInput-notchedOutline": {
        borderColor: "#af4f4f",
      },
      "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
        borderColor: "#af4f4f",
        borderWidth: "2px",
      },
      fontSize: "0.95rem",
    },
  };
  const primaryButtonSx = {
    height: "48px",
    fontWeight: 700,
    textTransform: "none",
    fontSize: "16px",
    backgroundColor: "#af4f4f",
    borderRadius: "10px",
    color: "#fff",
    "&:hover": {
      backgroundColor: "#8a3d3d",
      transform: "translateY(-1px)",
      boxShadow: "0px 8px 15px rgba(175, 79, 79, 0.2)",
    },
    transition: "all 0.2s ease",
    boxShadow: "0px 4px 10px rgba(175, 79, 79, 0.15)",
  };

  return (
    <Container
      maxWidth={false}
      sx={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        minHeight: "100vh",
        padding: "20px",
        background: "#af4f4f",
        overflowY: "auto",
      }}
    >
      <Helmet titleTemplate="%s - ArtMatch">
        <title>{titles[step]}</title>
      </Helmet>

      <Paper
        elevation={24}
        sx={{
          backgroundColor: "white",
          padding: isMobile ? "25px 20px" : "40px 35px",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "450px",
          boxShadow: "0px 15px 40px rgba(0, 0, 0, 0.2)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
          <Box
            component="img"
            src={Nexus}
            alt="ArtMatch"
            sx={{ height: 50, width: "auto" }}
          />
        </Box>

        <Typography
          variant="h6"
          align="center"
          gutterBottom
          sx={{
            fontWeight: 600,
            color: "#333",
            mb: 1,
            fontSize: { xs: "1.2rem", sm: "1.4rem" },
          }}
        >
          {titles[step]}
        </Typography>

        <Typography
          align="center"
          sx={{ color: "#666", fontSize: "0.9rem", mb: 2.5 }}
        >
          Step {stepNumber} of 3
        </Typography>

        <Typography
          align="center"
          sx={{ color: "#555", fontSize: "0.95rem", mb: 3 }}
        >
          {step === "details" &&
            "Enter your username or student number and the email linked to your account."}
          {step === "otp" &&
            `Enter the 6-digit verification code sent to ${email}.`}
          {step === "reset" && "Choose a new password for your account."}
        </Typography>

        <Stack spacing={2.5}>
          {step === "details" && (
            <Box component="form" onSubmit={handleSendCode}>
              <Stack spacing={2.5}>
                <Box>
                  <Typography
                    variant="body1"
                    component="label"
                    htmlFor="password-reset-identifier"
                    sx={{
                      fontWeight: 600,
                      color: "#444",
                      mb: 0.75,
                      ml: 0.5,
                      fontSize: "0.95rem",
                    }}
                  >
                    Username or Student Number
                  </Typography>
                  <TextField
                    id="password-reset-identifier"
                    fullWidth
                    variant="outlined"
                    placeholder="Enter your username or student number"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    autoComplete="username"
                    size="small"
                    required
                    disabled={loading}
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonRoundedIcon
                            sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>

                <Box>
                  <Typography
                    variant="body1"
                    component="label"
                    htmlFor="password-reset-email"
                    sx={{
                      fontWeight: 600,
                      color: "#444",
                      mb: 0.75,
                      ml: 0.5,
                      fontSize: "0.95rem",
                    }}
                  >
                    Email
                  </Typography>
                  <TextField
                    id="password-reset-email"
                    fullWidth
                    type="email"
                    variant="outlined"
                    placeholder="Enter your account email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    size="small"
                    required
                    disabled={loading}
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <EmailRoundedIcon
                            sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={loading}
                  sx={primaryButtonSx}
                >
                  {loading ? "Sending..." : "Send verification code"}
                </Button>
              </Stack>
            </Box>
          )}

          {step === "otp" && (
            <Box component="form" onSubmit={handleVerifyCode}>
              <Stack spacing={2.5}>
                <Box>
                  <Typography
                    variant="body1"
                    component="label"
                    htmlFor="password-reset-otp"
                    sx={{
                      fontWeight: 600,
                      color: "#444",
                      mb: 0.75,
                      ml: 0.5,
                      fontSize: "0.95rem",
                    }}
                  >
                    Verification Code
                  </Typography>
                  <TextField
                    id="password-reset-otp"
                    fullWidth
                    variant="outlined"
                    placeholder="Enter the 6-digit code"
                    value={otp}
                    onChange={(event) =>
                      setOtp(
                        event.target.value.replace(/\D/g, "").slice(0, 6),
                      )
                    }
                    inputProps={{ inputMode: "numeric", maxLength: 6 }}
                    size="small"
                    required
                    disabled={loading}
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <KeyRoundedIcon
                            sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>

                <Typography
                  variant="caption"
                  aria-live="polite"
                  sx={{ color: "#6b7280", ml: 0.5 }}
                >
                  {otpSecondsLeft > 0
                    ? `Code expires in ${Math.floor(otpSecondsLeft / 60)}:${String(
                        otpSecondsLeft % 60,
                      ).padStart(2, "0")}.`
                    : "This code has expired. Request another code."}
                </Typography>

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={loading || otpSecondsLeft <= 0}
                  sx={primaryButtonSx}
                >
                  {loading ? "Verifying..." : "Verify code"}
                </Button>

                <Button
                  type="button"
                  variant="text"
                  fullWidth
                  disabled={loading || resendCooldown > 0}
                  onClick={handleSendCode}
                  sx={{
                    minHeight: 44,
                    color: "#8a3d3d",
                    textTransform: "none",
                  }}
                >
                  {resendCooldown > 0
                    ? `Resend code in ${resendCooldown}s`
                    : "Resend code"}
                </Button>

                <Button
                  type="button"
                  variant="text"
                  fullWidth
                  disabled={loading}
                  onClick={() => {
                    setStep("details");
                    setOtpSecondsLeft(0);
                  }}
                  sx={{
                    minHeight: 44,
                    color: "#666",
                    textTransform: "none",
                  }}
                >
                  Change username or email
                </Button>
              </Stack>
            </Box>
          )}

          {step === "reset" && (
            <Box component="form" onSubmit={handleResetPassword}>
              <Stack spacing={2.5}>
                <Box>
                  <Typography
                    variant="body1"
                    component="label"
                    htmlFor="password-reset-new-password"
                    sx={{
                      fontWeight: 600,
                      color: "#444",
                      mb: 0.75,
                      ml: 0.5,
                      fontSize: "0.95rem",
                    }}
                  >
                    New Password
                  </Typography>
                  <TextField
                    id="password-reset-new-password"
                    fullWidth
                    type="password"
                    variant="outlined"
                    placeholder="Enter a new password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                    inputProps={{ minLength: 8, maxLength: 128 }}
                    size="small"
                    required
                    disabled={loading}
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <LockRoundedIcon
                            sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>

                <Box>
                  <Typography
                    variant="body1"
                    component="label"
                    htmlFor="password-reset-confirm-password"
                    sx={{
                      fontWeight: 600,
                      color: "#444",
                      mb: 0.75,
                      ml: 0.5,
                      fontSize: "0.95rem",
                    }}
                  >
                    Confirm New Password
                  </Typography>
                  <TextField
                    id="password-reset-confirm-password"
                    fullWidth
                    type="password"
                    variant="outlined"
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(event.target.value)
                    }
                    autoComplete="new-password"
                    inputProps={{ minLength: 8, maxLength: 128 }}
                    size="small"
                    required
                    disabled={loading}
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <LockRoundedIcon
                            sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={loading}
                  sx={primaryButtonSx}
                >
                  {loading ? "Updating..." : "Update password"}
                </Button>
              </Stack>
            </Box>
          )}

          <Typography align="center">
            <Link
              component={RouterLink}
              to="/admin/login"
              underline="hover"
              sx={{ color: "#af4f4f", fontWeight: 600 }}
            >
              Back to login
            </Link>
          </Typography>
        </Stack>
      </Paper>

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