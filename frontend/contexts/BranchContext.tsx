"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { adminApi } from "@/lib/api/admin";

export interface Organization {
  id: string;
  name: string;
  nameAm?: string;
}

export interface Branch {
  id: string;
  _id?: string;
  organizationId: string;
  name: string;
  nameAm?: string;
  address?: string;
  phone?: string;
  status?: "active" | "inactive";
  isActive?: boolean;
  settings?: {
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    operatingHours?: string;
  };
}

interface BranchContextProps {
  organization: Organization | null;
  branches: Branch[];
  selectedBranch: Branch | null;
  setSelectedBranch: (branchId: string) => void;
  refreshBranches: () => Promise<void>;
  /** Whether the current user is allowed to switch branches */
  canSwitchBranch: boolean;
  /** Whether to show "All Branches" option (Owner only) */
  showAllBranchesOption: boolean;
  /** Current user's role (e.g. OWNER, MANAGER, CASHIER, WAITER) */
  userRole: string | null;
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
  /** User profile from the auth query — passed in by AdminShell */
  userProfile?: {
    role: string;
    branchId?: string;
    assignedBranchIds?: string[];
  } | null;
}

export const BranchProvider = ({ children, userProfile }: BranchProviderProps) => {
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranchState] = useState<Branch | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const selectedBranchRef = useRef<Branch | null>(null);

  const commitSelectedBranch = useCallback((branch: Branch | null) => {
    selectedBranchRef.current = branch;
    setSelectedBranchState(branch);
  }, []);

  const role = userProfile?.role ?? null;
  const isOwner = role === "OWNER";
  const isManager = role === "MANAGER";
  const userRole = role;

  // Owners can freely switch and see "All Branches"
  // Managers can switch between their assigned branches only
  // Waiters/Cashiers are locked
  const canSwitchBranch = isOwner || isManager;
  const showAllBranchesOption = isOwner;

  const loadData = useCallback(async () => {
    try {
      const [orgs, branchesData] = await Promise.all([
        adminApi.getOrganizations(),
        adminApi.getBranches(),
      ]);

      if (orgs && orgs.length > 0) {
        setOrganization(orgs[0]);
      }

      if (branchesData && branchesData.length > 0) {
        setBranches(branchesData);

        // Auto-select the correct branch based on role
        if (!selectedBranchRef.current) {
          const storedBranchId = typeof window !== "undefined" ? localStorage.getItem("selectedBranchId") : null;
          
          if (isOwner) {
            // Owners can restore previous selection or default to null (All Branches)
            if (storedBranchId) {
              const restoredBranch = branchesData.find((b: Branch) => b.id === storedBranchId);
              if (restoredBranch) {
                commitSelectedBranch(restoredBranch);
              } else {
                commitSelectedBranch(null);
                localStorage.removeItem("selectedBranchId");
              }
            } else {
              commitSelectedBranch(null); // Default to global for owners
            }
          } else if (userProfile?.branchId) {
            // Non-owners default to their primary branch (and shouldn't be restoring global states)
            const primaryBranch = branchesData.find(
              (b: Branch) => b.id === userProfile.branchId || b._id === userProfile.branchId
            );
            
            const branchToSet = primaryBranch || branchesData[0];
            commitSelectedBranch(branchToSet);
            if (branchToSet && typeof window !== "undefined") {
              localStorage.setItem("selectedBranchId", branchToSet.id);
            }
          } else {
            const branchToSet = branchesData[0];
            commitSelectedBranch(branchToSet);
            if (branchToSet && typeof window !== "undefined") {
              localStorage.setItem("selectedBranchId", branchToSet.id);
            }
          }
        }
      }
    } catch (error) {
      console.error("Failed to fetch branch data:", error);
    } finally {
      setLoading(false);
    }
  }, [userProfile, isOwner, commitSelectedBranch]);

  useEffect(() => {
    if (userProfile) {
      // loadData only touches state after awaiting the API calls; the rule
      // cannot see past its own await boundary.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadData();
    }
  }, [userProfile, loadData]);

  const handleSetSelectedBranch = (branchId: string) => {
    if (!canSwitchBranch) return; // Locked roles can't switch

    if (branchId === "") {
      // "All Branches" — only Owners can do this
      if (showAllBranchesOption) {
        commitSelectedBranch(null);
        if (typeof window !== "undefined") {
          localStorage.removeItem("selectedBranchId");
        }
      }
      return;
    }

    const branch = branches.find((b) => b.id === branchId);
    if (branch) {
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
        organization,
        branches,
        selectedBranch,
        setSelectedBranch: handleSetSelectedBranch,
        refreshBranches: loadData,
        canSwitchBranch,
        showAllBranchesOption,
        userRole,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};

