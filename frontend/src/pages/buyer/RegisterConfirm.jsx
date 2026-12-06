import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation, useNavigate, Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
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
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import Nexus from "../../assets/Nexus.png";
import {
  sendBuyerRegistrationOtp,
  verifyBuyerRegistrationOtp,
} from "../../api/buyer/buyerAuthenticationAPI";
import { clearAuthData, setToken } from "../../../utils/auth";

const PENDING_REG_STORAGE_KEY = "artmatch_pending_buyer_registration";

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

const formatCountdown = (totalSeconds) => {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

const loadPendingRegistration = (locationState) => {
  if (locationState?.registrationData?.email) {
    try {
      sessionStorage.setItem(
        PENDING_REG_STORAGE_KEY,
        JSON.stringify(locationState.registrationData),
      );
    } catch {
      // Ignore storage quota errors
    }
    return locationState.registrationData;
  }

  try {
    const raw = sessionStorage.getItem(PENDING_REG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.email ? parsed : null;
  } catch {
    return null;
  }
};

export default function RegisterConfirm() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [registrationData] = useState(() =>
    loadPendingRegistration(location.state),
  );
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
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

  const handleGenerateOtp = async () => {
    if (!registrationData?.email || sendingOtp || resendCooldown > 0) return;

    setSendingOtp(true);
    try {
      const response = await sendBuyerRegistrationOtp({
        email: registrationData.email,
        username: registrationData.username,
        first_name: registrationData.first_name,
      });
      setOtpSent(true);
      setOtp("");
      setOtpSecondsLeft(Number(response?.expiresInSeconds) || 300);
      setResendCooldown(Number(response?.resendCooldownSeconds) || 30);
      showSnackbar(
        response?.message || "Verification OTP sent to your email.",
        "success",
      );
    } catch (error) {
      const retryAfter = Number(error?.response?.data?.retryAfterSeconds || 0);
      if (retryAfter > 0) {
        setResendCooldown(retryAfter);
      }
      const message =
        error.message || "Unable to send verification OTP right now.";
      showSnackbar(message, "error");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    if (event) event.preventDefault();
    if (!registrationData) return;

    if (!otpSent) {
      showSnackbar("Please click Generate OTP first to receive your code.", "error");
      return;
    }

    if (otpSecondsLeft <= 0) {
      showSnackbar("Your OTP has expired. Please generate a new OTP.", "error");
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      showSnackbar("Please enter the 6-digit OTP sent to your email.", "error");
      return;
    }

    setVerifyingOtp(true);
    try {
      const data = await verifyBuyerRegistrationOtp({
        ...registrationData,
        otp: otp.trim(),
      });

      clearAuthData("buyer");
      setToken("buyer", data?.token);
      localStorage.setItem("buyer_customer_id", data.customer_id);
      localStorage.setItem("buyer_username", data.username || "");
      localStorage.setItem("buyer_first_name", data.first_name || "");
      localStorage.setItem("buyer_last_name", data.last_name || "");
      localStorage.setItem("buyer_profile_image", data.profile_image || "");

      try {
        sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }

      navigate("/buyer/register/complete", {
        replace: true,
        state: {
          firstName: data.first_name || registrationData.first_name,
          username: data.username || registrationData.username,
          email: data.email || registrationData.email,
        },
      });
    } catch (error) {
      const message =
        error.message || "Unable to verify OTP. Please try again.";
      showSnackbar(message, "error");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const isExpired = otpSent && otpSecondsLeft <= 0;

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
        <title>Confirm Registration</title>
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
                display: { xs: "none", sm: "block" },
                color: "text.primary",
                fontWeight: "bold",
                fontSize: { xs: 14, sm: 18, lg: 20 },
                lineHeight: 1.2,
                whiteSpace: "nowrap",
              }}
            >
              RED <span style={{ color: "#ff0000" }}>NEXUS</span>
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
            College of Architecture and Fine Arts (CAFA)
          </Typography>
        </Box>

        {/* Right Verification Column */}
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
                  bgcolor: "rgba(233, 72, 72, 0.12)",
                  color: "#d43e3e",
                }}
              >
                <VerifiedUserRoundedIcon sx={{ fontSize: 30 }} />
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
              Verify Your Email
            </Typography>

            <Typography
              align="center"
              sx={{
                fontSize: "0.95rem",
                color: "#6d6d6d",
                mb: 3,
              }}
            >
              Confirm you are a real person and help us prevent spam by
              verifying your email with a one-time passcode.
            </Typography>

            {!registrationData ? (
              <Paper
                elevation={0}
                sx={{
                  p: 3,
                  borderRadius: 2.5,
                  bgcolor: "#ffffff",
                  border: "1px solid rgba(0,0,0,0.08)",
                  textAlign: "center",
                }}
              >
                <Typography
                  sx={{ fontWeight: 700, color: "#222222", mb: 1 }}
                >
                  Registration Details Not Found
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ color: "#6d6d6d", mb: 2.5 }}
                >
                  Please fill out the registration form first so we know where
                  to send your verification code.
                </Typography>
                <Button
                  component={RouterLink}
                  to="/buyer/register"
                  variant="contained"
                  fullWidth
                  sx={{
                    height: 48,
                    borderRadius: 2,
                    bgcolor: "#e94848",
                    color: "#fff",
                    textTransform: "none",
                    fontWeight: 700,
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#d93b3b" },
                  }}
                >
                  Back to Registration
                </Button>
              </Paper>
            ) : (
              <Box component="form" onSubmit={handleVerifyOtp} noValidate>
                <Stack spacing={2.2}>
                  {/* Email summary card */}
                  <Paper
                    elevation={0}
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      bgcolor: "#ffffff",
                      border: "1px solid rgba(0,0,0,0.1)",
                      display: "flex",
                      alignItems: "center",
                      gap: 1.5,
                    }}
                  >
                    <EmailRoundedIcon sx={{ color: "#d43e3e", fontSize: 22 }} />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography
                        sx={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          color: "#6d6d6d",
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                        }}
                      >
                        Verification Email
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: "0.95rem",
                          fontWeight: 700,
                          color: "#222222",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {registrationData.email}
                      </Typography>
                    </Box>
                    <Button
                      type="button"
                      size="small"
                      onClick={() =>
                        navigate("/buyer/register", {
                          state: { registrationData },
                        })
                      }
                      disabled={sendingOtp || verifyingOtp}
                      sx={{
                        color: "#d43e3e",
                        fontWeight: 700,
                        textTransform: "none",
                        flexShrink: 0,
                      }}
                    >
                      Edit
                    </Button>
                  </Paper>

                  {/* Generate / Resend OTP Action */}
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

                  {/* OTP Validity Countdown Status */}
                  {otpSent && (
                    <Paper
                      elevation={0}
                      sx={{
                        px: 2,
                        py: 1.4,
                        borderRadius: 2,
                        bgcolor: isExpired
                          ? "rgba(237, 108, 2, 0.08)"
                          : "#ffffff",
                        border: "1px solid",
                        borderColor: isExpired
                          ? "rgba(237, 108, 2, 0.35)"
                          : "rgba(0,0,0,0.1)",
                        display: "flex",
                        alignItems: "center",
                        gap: 1.25,
                      }}
                    >
                      <TimerOutlinedIcon
                        sx={{
                          fontSize: 20,
                          color: isExpired ? "#ed6c02" : "#d43e3e",
                          flexShrink: 0,
                        }}
                      />
                      <Typography
                        variant="body2"
                        sx={{
                          color: isExpired ? "#9a3412" : "#334155",
                          fontSize: "0.86rem",
                        }}
                      >
                        {isExpired ? (
                          "This OTP has expired after 5 minutes. Click Generate New OTP to get a fresh code."
                        ) : (
                          <>
                            OTP sent to your email. Valid for{" "}
                            <strong>{formatCountdown(otpSecondsLeft)}</strong>.
                          </>
                        )}
                      </Typography>
                    </Paper>
                  )}

                  {/* 6-Digit OTP Input */}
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
                          : "Check your inbox (or Spam folder) for the 6-digit ArtMatch code."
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
                        "& .MuiFormHelperText-root:not(.Mui-error)": {
                          color: "#6b7280",
                        },
                      }}
                    />
                  </Box>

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
                        <span>Verifying &amp; Creating Account...</span>
                      </Stack>
                    ) : (
                      "Verify OTP & Complete Registration"
                    )}
                  </Button>

                  <Button
                    type="button"
                    startIcon={<ArrowBackRoundedIcon />}
                    onClick={() =>
                      navigate("/buyer/register", {
                        state: { registrationData },
                      })
                    }
                    disabled={sendingOtp || verifyingOtp}
                    sx={{
                      color: "#4b4b4b",
                      textTransform: "none",
                      fontWeight: 600,
                    }}
                  >
                    Back to Registration Form
                  </Button>
                </Stack>
              </Box>
            )}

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
                Red Nexus © {new Date().getFullYear()} 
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
