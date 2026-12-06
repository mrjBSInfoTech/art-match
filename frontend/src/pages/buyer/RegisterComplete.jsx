import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation, useNavigate, Link as RouterLink } from "react-router-dom";
import {
  Box,
  Button,
  Container,
  LinearProgress,
  Link,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import Nexus from "../../assets/Nexus.png";

const REDIRECT_SECONDS = 5;

export default function RegisterComplete() {
  const navigate = useNavigate();
  const location = useLocation();
  const [secondsLeft, setSecondsLeft] = useState(REDIRECT_SECONDS);

  const firstName =
    location.state?.firstName || localStorage.getItem("buyer_first_name") || "";
  const email = location.state?.email || "";

  useEffect(() => {
    if (secondsLeft <= 0) {
      navigate("/buyer/main", { replace: true });
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [secondsLeft, navigate]);

  const progress = ((REDIRECT_SECONDS - secondsLeft) / REDIRECT_SECONDS) * 100;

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
        <title>Registration Complete</title>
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

        {/* Right Completion Column */}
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
            <Paper
              elevation={0}
              sx={{
                p: { xs: 3, sm: 4 },
                borderRadius: 3,
                bgcolor: "#ffffff",
                border: "1px solid rgba(0,0,0,0.08)",
                boxShadow: "0 12px 30px rgba(0,0,0,0.05)",
                textAlign: "center",
              }}
            >
              <Stack spacing={2.2} alignItems="center">
                <Box
                  sx={{
                    width: 68,
                    height: 68,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    bgcolor: "rgba(46, 125, 50, 0.12)",
                    color: "#2e7d32",
                  }}
                >
                  <CheckCircleRoundedIcon sx={{ fontSize: 40 }} />
                </Box>

                <Typography
                  sx={{
                    fontSize: { xs: "1.8rem", sm: "2.25rem" },
                    fontWeight: 800,
                    color: "#222222",
                    letterSpacing: "-0.04em",
                    lineHeight: 1.15,
                  }}
                >
                  Account Verified!
                </Typography>

                <Typography
                  sx={{
                    fontSize: "0.96rem",
                    color: "#5c5c5c",
                    lineHeight: 1.6,
                  }}
                >
                  {firstName
                    ? `Welcome to Red Nexus, ${firstName}! `
                    : "Welcome to Red Nexus! "}
                  Your email{email ? ` (${email})` : ""} has been confirmed and
                  your buyer account is ready.
                </Typography>

                <Box sx={{ width: "100%", pt: 1 }}>
                  <Typography
                    sx={{
                      fontSize: "0.9rem",
                      fontWeight: 700,
                      color: "#d43e3e",
                      mb: 1,
                    }}
                  >
                    Redirecting to the main page in {secondsLeft}{" "}
                    {secondsLeft === 1 ? "second" : "seconds"}...
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={progress}
                    sx={{
                      height: 8,
                      borderRadius: 99,
                      bgcolor: "rgba(233, 72, 72, 0.14)",
                      "& .MuiLinearProgress-bar": {
                        borderRadius: 99,
                        bgcolor: "#e94848",
                      },
                    }}
                  />
                </Box>

                <Button
                  type="button"
                  variant="contained"
                  fullWidth
                  endIcon={<ArrowForwardRoundedIcon />}
                  onClick={() => navigate("/buyer/main", { replace: true })}
                  sx={{
                    mt: 1,
                    height: 50,
                    borderRadius: 2,
                    bgcolor: "#e94848",
                    color: "#fff",
                    textTransform: "none",
                    fontSize: "1rem",
                    fontWeight: 700,
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#d93b3b" },
                  }}
                >
                  Go to Main Page Now
                </Button>
              </Stack>
            </Paper>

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
    </Container>
  );
}
