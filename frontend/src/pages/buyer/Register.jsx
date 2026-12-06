import { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation, useNavigate, Link as RouterLink } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Container,
  FormControlLabel,
  InputAdornment,
  Link,
  Slide,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import LocalPhoneRoundedIcon from "@mui/icons-material/LocalPhoneRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import { checkBuyerRegistration } from "../../api/buyer/buyerAuthenticationAPI";
import Nexus from "../../assets/Nexus.png";
import { isAuthenticated } from "../../../utils/auth";

const PENDING_REG_STORAGE_KEY = "artmatch_pending_buyer_registration";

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

const labelSx = {
  fontSize: "0.74rem",
  letterSpacing: "0.08em",
  fontWeight: 700,
  color: "#4b4b4b",
  textTransform: "uppercase",
  mb: 0.75,
};

const inputSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 1.5,
    background: "#f4f4f4",
    color: "black",
    height: 48,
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

export default function Register() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const initialDraft = location.state?.registrationData || {};

  const [username, setUsername] = useState(initialDraft.username || "");
  const [firstName, setFirstName] = useState(initialDraft.first_name || "");
  const [lastName, setLastName] = useState(initialDraft.last_name || "");
  const [email, setEmail] = useState(initialDraft.email || "");
  const [emailTouched, setEmailTouched] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState(
    initialDraft.phone_number || "",
  );
  const [password, setPassword] = useState(initialDraft.password || "");
  const [confirmPassword, setConfirmPassword] = useState(
    initialDraft.password || "",
  );
  const [consentAccepted, setConsentAccepted] = useState(
    Boolean(initialDraft.consent_accepted),
  );
  const [formError, setFormError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState("success");

  useEffect(() => {
    if (isAuthenticated("buyer")) {
      navigate("/buyer/main", { replace: true });
    }
  }, [navigate]);

  const emailError = emailTouched ? validateEmail(email) : "";
  const passwordsMismatch =
    Boolean(confirmPassword) && password !== confirmPassword;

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

  const handleRegister = async (event) => {
    if (event) event.preventDefault();
    setEmailTouched(true);
    setFormError("");

    if (
      !username.trim() ||
      !firstName.trim() ||
      !lastName.trim() ||
      !email.trim() ||
      !phoneNumber.trim() ||
      !password ||
      !confirmPassword
    ) {
      const msg = "Please fill in all fields.";
      setFormError(msg);
      showSnackbar(msg, "error");
      return;
    }

    const emailValidationError = validateEmail(email);
    if (emailValidationError) {
      setFormError(emailValidationError);
      showSnackbar(emailValidationError, "error");
      return;
    }

    if (password.length < 6) {
      const msg = "Password must be at least 6 characters.";
      setFormError(msg);
      showSnackbar(msg, "error");
      return;
    }

    if (password !== confirmPassword) {
      const msg = "Passwords do not match.";
      setFormError(msg);
      showSnackbar(msg, "error");
      return;
    }

    if (!consentAccepted) {
      const msg =
        "Please agree to the Terms of Service and Privacy Policy (RA 10173) to create an account.";
      setFormError(msg);
      showSnackbar(msg, "error");
      return;
    }

    const registrationData = {
      username: username.trim(),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      email: email.trim(),
      phone_number: phoneNumber.trim(),
      password,
      consent_accepted: true,
      consent_version: "1.0",
    };

    setIsLoading(true);
    try {
      await checkBuyerRegistration(registrationData);

      try {
        sessionStorage.setItem(
          PENDING_REG_STORAGE_KEY,
          JSON.stringify(registrationData),
        );
      } catch {
        // Ignore storage errors
      }

      navigate("/buyer/register/confirm", {
        state: { registrationData },
      });
    } catch (error) {
      const errorMessage =
        error.response?.data?.message ||
        error.message ||
        "Unable to continue registration";
      setFormError(errorMessage);
      showSnackbar(errorMessage, "error");
    } finally {
      setIsLoading(false);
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
        <title>Register</title>
      </Helmet>

      <Box
        sx={{
          maxWidth: 1360,
          minHeight: "calc(100vh - 40px)",
          mx: "auto",
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1.02fr 0.98fr" },
          background: "#f2f1ef",
        }}
      >
        {/* Left Showcase Column (matches Login.jsx light theme) */}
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
                  height: { xs: 260, sm: 310 },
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

        {/* Right Form Column (matches Login.jsx light theme) */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            px: { xs: 2.5, md: 5 },
            py: { xs: 3, md: 4 },
          }}
        >
          <Box sx={{ width: "100%", maxWidth: 520 }}>
            <Typography
              align="center"
              sx={{
                fontSize: { xs: "2.1rem", md: "2.9rem" },
                fontWeight: 700,
                color: "#222222",
                letterSpacing: "-0.06em",
                mb: 1,
              }}
            >
              Create Account
            </Typography>

            <Typography
              align="center"
              sx={{
                fontSize: "0.95rem",
                color: "#6d6d6d",
                mb: 2.5,
              }}
            >
              Join Red Nexus to discover and support original student artworks.
            </Typography>

            <Box component="form" onSubmit={handleRegister} noValidate>
              <Stack spacing={1.8}>
                <Box>
                  <Typography sx={labelSx}>Username</Typography>
                  <TextField
                    fullWidth
                    variant="outlined"
                    placeholder="Enter your username"
                    name="username"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isLoading}
                    size="small"
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonRoundedIcon
                            sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                    sx={inputSx}
                  />
                </Box>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                    gap: 1.8,
                  }}
                >
                  <Box>
                    <Typography sx={labelSx}>First Name</Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      placeholder="First name"
                      name="first_name"
                      autoComplete="given-name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      disabled={isLoading}
                      size="small"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <PersonRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                      }}
                      sx={inputSx}
                    />
                  </Box>

                  <Box>
                    <Typography sx={labelSx}>Last Name</Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      placeholder="Last name"
                      name="last_name"
                      autoComplete="family-name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      disabled={isLoading}
                      size="small"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <PersonRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                      }}
                      sx={inputSx}
                    />
                  </Box>
                </Box>

                <Box>
                  <Typography sx={labelSx}>Email</Typography>
                  <TextField
                    fullWidth
                    variant="outlined"
                    placeholder="Enter your email"
                    type="email"
                    autoComplete="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setEmailTouched(true)}
                    error={Boolean(emailError)}
                    helperText={
                      emailError ||
                      "We will send a 5-minute OTP to verify this email next."
                    }
                    disabled={isLoading}
                    size="small"
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <EmailRoundedIcon
                            sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                    sx={inputSx}
                  />
                </Box>

                <Box>
                  <Typography sx={labelSx}>Phone Number</Typography>
                  <TextField
                    fullWidth
                    variant="outlined"
                    placeholder="Enter your phone number"
                    type="tel"
                    autoComplete="tel"
                    name="phone_number"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    disabled={isLoading}
                    size="small"
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <LocalPhoneRoundedIcon
                            sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                          />
                        </InputAdornment>
                      ),
                    }}
                    sx={inputSx}
                  />
                </Box>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                    gap: 1.8,
                  }}
                >
                  <Box>
                    <Typography sx={labelSx}>Password</Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      placeholder="Create a password"
                      type="password"
                      autoComplete="new-password"
                      name="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isLoading}
                      size="small"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <LockRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                      }}
                      sx={inputSx}
                    />
                  </Box>

                  <Box>
                    <Typography sx={labelSx}>Confirm Password</Typography>
                    <TextField
                      fullWidth
                      variant="outlined"
                      placeholder="Confirm password"
                      type="password"
                      autoComplete="new-password"
                      name="confirmPassword"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      error={passwordsMismatch}
                      helperText={
                        passwordsMismatch ? "Passwords do not match." : ""
                      }
                      disabled={isLoading}
                      size="small"
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <LockRoundedIcon
                              sx={{ color: "#b7b5b1", fontSize: "1.15rem" }}
                            />
                          </InputAdornment>
                        ),
                      }}
                      sx={inputSx}
                    />
                  </Box>
                </Box>

                <FormControlLabel
                  control={
                    <Checkbox
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      disabled={isLoading}
                      sx={{
                        color: "#d43e3e",
                        "&.Mui-checked": { color: "#d43e3e" },
                      }}
                    />
                  }
                  label={
                    <Typography
                      variant="body2"
                      sx={{ color: "#555555", fontSize: "0.84rem" }}
                    >
                      I have read and agree to the{" "}
                      <Link
                        component={RouterLink}
                        to="/buyer/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        underline="hover"
                        sx={{ fontWeight: 700, color: "#d63d3d" }}
                      >
                        Terms of Service
                      </Link>{" "}
                      and{" "}
                      <Link
                        component={RouterLink}
                        to="/buyer/privacy-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        underline="hover"
                        sx={{ fontWeight: 700, color: "#d63d3d" }}
                      >
                        Data Privacy Policy (RA 10173)
                      </Link>
                      , and I consent to the collection and processing of my
                      personal data.
                    </Typography>
                  }
                  sx={{ alignItems: "flex-start", mt: 0.25, ml: 0 }}
                />

                {formError && (
                  <Alert severity="error" sx={{ borderRadius: 2 }}>
                    {formError}
                  </Alert>
                )}

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={isLoading}
                  sx={{
                    height: 52,
                    borderRadius: 2,
                    bgcolor: "#e94848",
                    color: "#fff",
                    textTransform: "none",
                    fontSize: "1.04rem",
                    fontWeight: 700,
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#d93b3b" },
                  }}
                >
                  {isLoading ? (
                    <Stack direction="row" spacing={1} alignItems="center">
                      <CircularProgress size={18} color="inherit" />
                      <span>Checking Details...</span>
                    </Stack>
                  ) : (
                    "Continue to Verification"
                  )}
                </Button>
              </Stack>
            </Box>

            <Typography
              align="center"
              sx={{
                mt: 3,
                fontSize: "0.95rem",
                color: "#4b4b4b",
              }}
            >
              Already have an account?{" "}
              <Link
                component={RouterLink}
                to="/buyer/login"
                underline="hover"
                sx={{ color: "#dc3b38", fontWeight: 700 }}
              >
                Sign in here
              </Link>
            </Typography>

            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                gap: 2,
                mt: 3.5,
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
        autoHideDuration={4000}
        onClose={closeSnackbar}
        TransitionComponent={SlideTransition}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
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
