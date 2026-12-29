import { UserService } from "@/features/auth/services/registerService";
import { UserRequest } from "@/features/auth/types/userTypes";
import { create } from "zustand";
import { toast } from "sonner";

interface RegisterState {
  isLoading: boolean;
  error: string | null;
  users: UserRequest[] | null;
  success: string | null;

  register: (email: string, password: string, role:string) => Promise<void>;
  getUsers: () => void;
  deleteUser: (userId: string) => void;
}

export const useRegisterStore = create<RegisterState>((set, get) => ({
  isLoading: false,
  error: null,
  users: null,
  success: null,
  register: async (email: string, password: string, role:string) => {
    set({ isLoading: true, error: null });
    try {
      await UserService.register(email, password, role);
      set({ success: "User registered successfully" });
      toast.success(`El usuario ${email} se registro correctamente`);
    } catch (error) {
      const { message } = error as Error;
      set({ error: message, isLoading: false });
      toast.error(message);
      throw error;
    }
    await get().getUsers();
  },
  getUsers: async () => {
    set({ isLoading: true, error: null });
    try {
      const users = await UserService.getUsers();
      set({
        isLoading: false,
        users: Array.isArray(users) ? users : [users],
        error: null,
      });
      return users;
    } catch {
      set({
        error: "Error fetching user",
        isLoading: false,
      });
    }
  },
  deleteUser: async (userId: string) => {
    set({ isLoading: true, error: null });
    try {
      await UserService.deleteUser(userId);
      set((state) => ({
        users: state.users?.filter((user) => user.id !== userId) || null,
        isLoading: false,
        error: null,
        success: "User deleted successfully",
      }));
    } catch {
      set({
        error: "Error deleting user",
        isLoading: false,
        success: null,
      });
    }
  },

}))