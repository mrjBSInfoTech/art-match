import axios from "axios";
import { API_BASE_URL } from "./apiBase.js";

const api = axios.create({
  baseURL: `${API_BASE_URL}/api/authenticate`,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
  timeout: 10000,
});

const handleError = (error) => {
  if (error.response) {
    const message =
      error.response.data && typeof error.response.data === "object"
        ? error.response.data.message
        : null;
    const errorObj = new Error(message || "Server error");
    errorObj.response = error.response;
    throw errorObj;
  }
  if (error.request) {
    throw new Error("Server not responding");
  }
  throw new Error("Unexpected error occurred");
};

export const loginUser = async ({ identifier, password }) => {
  try {
    const response = await api.post("/login", { identifier, password });
    return response.data;
  } catch (error) {
    handleError(error);
  }
};

export const sendAccountPasswordResetOtp = async ({ identifier, email }) => {
  try {
    const response = await api.post(
      "/forgot-password/send-otp",
      {
        identifier,
        email,
      },
      { timeout: 30000 },
    );
    return response.data;
  } catch (error) {
    handleError(error);
  }
};

export const verifyAccountPasswordResetOtp = async ({
  identifier,
  email,
  otp,
}) => {
  try {
    const response = await api.post(
      "/forgot-password/verify-otp",
      {
        identifier,
        email,
        otp,
      },
      { timeout: 20000 },
    );
    return response.data;
  } catch (error) {
    handleError(error);
  }
};

export const resetAccountPassword = async ({ resetToken, newPassword }) => {
  try {
    const response = await api.post("/forgot-password/reset", {
      resetToken,
      newPassword,
    });
    return response.data;
  } catch (error) {
    handleError(error);
  }
};
