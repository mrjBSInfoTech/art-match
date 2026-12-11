import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Container,
  InputAdornment,
  Link,
  Paper,
  Snackbar,
  Slide,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import LockIcon from "@mui/icons-material/Lock";
import PersonIcon from "@mui/icons-material/Person";
import { loginUser } from "../../api/authenticationAPI";
import Nexus from "../../assets/Nexus.png";
import {
  clearAuthData,
  getAuthSection,
  isAuthenticated,
  setToken,
} from "../../../utils/auth";

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

const Login = () => {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState("");
  const [snackbarSeverity, setSnackbarSeverity] = useState("success");
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  useEffect(() => {
    const activeSection = getAuthSection();
    if (
      (activeSection === "seller" || !activeSection) &&
      isAuthenticated("seller")
    ) {
      navigate("/seller/dashboard", { replace: true });
    } else if (
      (activeSection === "admin" || !activeSection) &&
      isAuthenticated("admin")
    ) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [navigate]);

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

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      showSnackbar("Please fill in all fields", "error");
      return;
    }

    try {
      const data = await loginUser({ identifier, password });
      const accountType = data?.account_type;
      if (!["admin", "seller"].includes(accountType)) {
        throw new Error("The account type could not be determined.");
      }

      clearAuthData(accountType);
      setToken(accountType, data.token);

      let destination;
      const requestedPath = location.state?.from;
      if (accountType === "admin") {
        localStorage.setItem("admin_id", data.admin_id);
        localStorage.setItem("admin_username", data.username || "");
        localStorage.setItem("admin_first_name", data.first_name || "");
        localStorage.setItem("admin_last_name", data.last_name || "");
        localStorage.setItem("admin_image", data.image || "");
        localStorage.setItem("admin_role", data.role || "");
        localStorage.setItem("admin_can_add", data.can_add);
        localStorage.setItem("admin_can_edit", data.can_edit);
        localStorage.setItem("admin_can_delete", data.can_delete);
        localStorage.setItem("admin_can_promote", data.can_promote);
        localStorage.setItem("admin_can_demote", data.can_demote);
        localStorage.setItem("admin_password_changed", data.password_changed);
        localStorage.setItem(
          "admin_created_at",
          data.created_at || data.date_created || "",
        );
        localStorage.setItem("admin_updated_at", data.updated_at || "");
        destination =
          requestedPath?.pathname?.startsWith("/admin/")
            ? `${requestedPath.pathname}${requestedPath.search || ""}${requestedPath.hash || ""}`
            : "/admin/dashboard";
      } else {
        localStorage.setItem("seller_student_id", data.student_id || "");
        localStorage.setItem("seller_first_name", data.first_name || "");
        localStorage.setItem("seller_middle_name", data.middle_name || "");
        localStorage.setItem("seller_last_name", data.last_name || "");
        localStorage.setItem("seller_profile_image", data.profile_image || "");
        destination =
          requestedPath?.pathname?.startsWith("/seller/")
            ? `${requestedPath.pathname}${requestedPath.search || ""}${requestedPath.hash || ""}`
            : "/seller/dashboard";
      }

      showSnackbar("Login successful!", "success");
      navigate(destination, { replace: true });
    } catch (error) {
      showSnackbar(`Login failed: ${error.message}`, "error");
    }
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
        <title>Login</title>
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
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            mb: 2,
          }}
        >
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
            fontWeight: "600",
            color: "#333",
            mb: 3,
            fontSize: { xs: "1.2rem", sm: "1.4rem" },
          }}
        >
          Log In
        </Typography>

        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            handleLogin();
          }}
        >
          <Stack spacing={2.5}>
              <Box>
                <Typography
                  variant="body1"
                  sx={{
                    fontWeight: "600",
                    color: "#444",
                    mb: 0.75,
                    ml: 0.5,
                    fontSize: "0.95rem",
                  }}
                >
                  Username or Student Number
                </Typography>
                <TextField
                  fullWidth
                  variant="outlined"
                  placeholder="Enter your username or student number"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  size="small"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonIcon
                          sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                        />
                      </InputAdornment>
                    ),
                    sx: {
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
                  }}
                />
              </Box>

              <Box>
                <Typography
                  variant="body1"
                  sx={{
                    fontWeight: "600",
                    color: "#444",
                    mb: 0.75,
                    ml: 0.5,
                    fontSize: "0.95rem",
                  }}
                >
                  Password
                </Typography>
                <TextField
                  fullWidth
                  type="password"
                  variant="outlined"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  size="small"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockIcon
                          sx={{ color: "#af4f4f", fontSize: "1.25rem" }}
                        />
                      </InputAdornment>
                    ),
                    sx: {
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
                  }}
                />
              </Box>

              <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                <Link
                  component={RouterLink}
                  to="/admin/forgot-password"
                  underline="hover"
                  sx={{ color: "#af4f4f", fontWeight: 600, fontSize: "0.9rem" }}
                >
                  Forgot password?
                </Link>
              </Box>

              <Button
                type="submit"
                variant="contained"
                fullWidth
                sx={{
                  height: "48px",
                  fontWeight: "700",
                  textTransform: "none",
                  fontSize: "16px",
                  backgroundColor: "#af4f4f",
                  borderRadius: "10px",
                  color: "#fff",
                  mt: 1.5,
                  "&:hover": {
                    backgroundColor: "#8a3d3d",
                    transform: "translateY(-1px)",
                    boxShadow: "0px 8px 15px rgba(175, 79, 79, 0.2)",
                  },
                  transition: "all 0.2s ease",
                  boxShadow: "0px 4px 10px rgba(175, 79, 79, 0.15)",
                }}
              >
                Login
              </Button>
          </Stack>
        </Box>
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
    </Container>
  );
};

export default Login;
