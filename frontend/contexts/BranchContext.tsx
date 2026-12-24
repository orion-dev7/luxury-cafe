"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { adminApi } from "@/lib/api/admin";
import type { Branch } from "@/types";

interface BranchContextProps {
  branches: Branch[];
  selectedBranch: Branch | null;
  setSelectedBranch: (branchId: string) => void;
  refreshBranches: () => Promise<void>;
  /** Whether the current user is allowed to switch branches. */
  canSwitchBranch: boolean;
  /** Whether to show "All Branches" option (OWNER only). */
  showAllBranchesOption: boolean;
  /** Current user's role — OWNER or ADMIN. */
  userRole: string | null;
  /** Register a guard that can veto a branch switch (e.g. unsaved edits). */
  registerBranchChangeGuard: (
    guard: ((nextBranchId: string) => boolean) | null,
  ) => void;
}

const BranchContext = createContext<BranchContextProps | null>(null);

export const useBranch = () => {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error("useBranch must be used within a BranchProvider");
  }
  return context;
};

interface BranchProviderProps {
  children: React.ReactNode;
  /** User profile from the auth query — passed in by AdminShell. */
  userProfile?: {
    role: string;
    branchIds?: string[];
  } | null;
}

export const BranchProvider = ({
  children,
  userProfile,
}: BranchProviderProps) => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranchState] = useState<Branch | null>(
    null,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const selectedBranchRef = useRef<Branch | null>(null);
  const branchChangeGuardRef = useRef<((nextBranchId: string) => boolean) | null>(
    null,
  );

  const registerBranchChangeGuard = useCallback(
    (guard: ((nextBranchId: string) => boolean) | null) => {
      branchChangeGuardRef.current = guard;
    },
    [],
  );

  const commitSelectedBranch = useCallback((branch: Branch | null) => {
    selectedBranchRef.current = branch;
    setSelectedBranchState(branch);
  }, []);

  const role = userProfile?.role ?? null;
  const isOwner = role === "OWNER";
  const userRole = role;

  // Owners can switch between any branches and see "All Branches".
  // Admins can switch between their assigned branches.
  const canSwitchBranch = isOwner || branches.length > 1;
  const showAllBranchesOption = isOwner;

  const loadData = useCallback(async () => {
    try {
      const branchesData = await adminApi.getBranches();
      const list = Array.isArray(branchesData) ? branchesData : [];
      setBranches(list);

      const current = selectedBranchRef.current;
      if (current) {
        // Keep the selected branch object in sync with refreshed fields
        // (e.g. isAcceptingOrders) and drop it if it is no longer accessible.
        const refreshed = list.find((b) => b.id === current.id);
        if (refreshed) {
          commitSelectedBranch(refreshed);
        } else if (isOwner) {
          commitSelectedBranch(null);
          if (typeof window !== "undefined") {
            localStorage.removeItem("selectedBranchId");
          }
        } else if (list.length > 0) {
          commitSelectedBranch(list[0]);
          if (typeof window !== "undefined") {
            localStorage.setItem("selectedBranchId", list[0].id);
          }
        } else {
          commitSelectedBranch(null);
        }
        return;
      }

      if (list.length > 0 && !selectedBranchRef.current) {
        const storedBranchId =
          typeof window !== "undefined"
            ? localStorage.getItem("selectedBranchId")
            : null;

        if (isOwner) {
          // Owners default to All Branches unless a valid branch was saved.
          if (storedBranchId) {
            const restored = list.find((b) => b.id === storedBranchId);
            if (restored) {
              commitSelectedBranch(restored);
            } else {
              commitSelectedBranch(null);
              if (typeof window !== "undefined") {
                localStorage.removeItem("selectedBranchId");
              }
            }
          } else {
            commitSelectedBranch(null);
          }
        } else {
          // Admins are scoped to their assigned branches; restore a saved one
          // when still accessible, otherwise pick the first accessible branch.
          const restored = storedBranchId
            ? list.find((b) => b.id === storedBranchId)
            : undefined;
          const branchToSet = restored ?? list[0];
          commitSelectedBranch(branchToSet);
          if (branchToSet && typeof window !== "undefined") {
            localStorage.setItem("selectedBranchId", branchToSet.id);
          }
        }
      }
    } catch (error) {
      console.error("Failed to fetch branch data:", error);
    } finally {
      setLoading(false);
    }
  }, [isOwner, commitSelectedBranch]);

  useEffect(() => {
    if (userProfile) {
      // loadData only touches state after awaiting the API call; the rule
      // cannot see past its own await boundary.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadData();
    }
  }, [userProfile, loadData]);

  const handleSetSelectedBranch = (branchId: string) => {
    if (!canSwitchBranch) return;

    if (branchId === "") {
      // "All Branches" — only owners can do this.
      if (showAllBranchesOption) {
        if (
          branchChangeGuardRef.current &&
          !branchChangeGuardRef.current(branchId)
        ) {
          return;
        }
        commitSelectedBranch(null);
        if (typeof window !== "undefined") {
          localStorage.removeItem("selectedBranchId");
        }
      }
      return;
    }

    const branch = branches.find((b) => b.id === branchId);
    if (branch) {
      if (
        branchChangeGuardRef.current &&
        !branchChangeGuardRef.current(branchId)
      ) {
        return;
      }
      commitSelectedBranch(branch);
      if (typeof window !== "undefined") {
        localStorage.setItem("selectedBranchId", branch.id);
      }
    }
  };

  if (loading && userProfile) {
    return null;
  }

  return (
    <BranchContext.Provider
      value={{
        branches,
        selectedBranch,
        setSelectedBranch: handleSetSelectedBranch,
        refreshBranches: loadData,
        canSwitchBranch,
        showAllBranchesOption,
        userRole,
        registerBranchChangeGuard,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};
