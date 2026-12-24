"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminUser } from "@/lib/admin";
import { authClient } from "@/lib/auth-client";
import { useAdminGuard } from "@/lib/use-admin-guard";

const USERS_PAGE_SIZE = 20;

const ROLE_OPTIONS = [
  { value: "user", label: "Customer" },
  { value: "seller", label: "Seller" },
  { value: "admin", label: "Admin" },
];

const SEARCH_FIELD_OPTIONS = [
  { value: "email", label: "Email" },
  { value: "name", label: "Name" },
];

export function AdminUsers() {
  const { session, isAdmin, isPending } = useAdminGuard();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [searchValue, setSearchValue] = useState("");
  const [searchField, setSearchField] = useState<"email" | "name">("email");
  const [searchText, setSearchText] = useState("");
  const [fieldInput, setFieldInput] = useState<"email" | "name">("email");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    authClient.admin
      .listUsers({
        query: {
          limit: USERS_PAGE_SIZE,
          offset: page * USERS_PAGE_SIZE,
          searchValue: searchValue || undefined,
          searchField,
          sortBy: "createdAt",
          sortDirection: "desc",
        },
      })
      .then((result) => {
        if (cancelled) return;
        if (result.error) {
          setError(result.error.message ?? "Unable to load users.");
          setUsers([]);
          setTotal(0);
          return;
        }
        setUsers(result.data?.users ?? []);
        setTotal(result.data?.total ?? 0);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load users.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, page, searchValue, searchField, refreshKey]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSearchText(searchText.trim());
    setSearchField(fieldInput);
    setSearchValue(searchText.trim());
    setPage(0);
    setRefreshKey((current) => current + 1);
    setLoading(true);
  }

  function changePage(nextPage: number) {
    setError(null);
    setPage(nextPage);
    setLoading(true);
  }

  async function handleSetRole(
    user: AdminUser,
    role: "user" | "seller" | "admin",
  ) {
    setBusyUserId(user.id);
    setError(null);
    try {
      const result = await authClient.admin.setRole({
        userId: user.id,
        role,
      });
      if (result.error) {
        setError(result.error.message ?? "Unable to change the role.");
        return;
      }
      const updated = result.data?.user;
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id
            ? { ...item, ...(updated ?? {}), role: updated?.role ?? role }
            : item,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to change the role.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleBan(user: AdminUser) {
    setBusyUserId(user.id);
    setError(null);
    try {
      const result = await authClient.admin.banUser({
        userId: user.id,
        banReason: "Blocked by admin",
      });
      if (result.error) {
        setError(result.error.message ?? "Unable to block the user.");
        return;
      }
      const updated = result.data?.user;
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id
            ? { ...item, ...(updated ?? {}), banned: updated?.banned ?? true }
            : item,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to block the user.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleUnban(user: AdminUser) {
    setBusyUserId(user.id);
    setError(null);
    try {
      const result = await authClient.admin.unbanUser({ userId: user.id });
      if (result.error) {
        setError(result.error.message ?? "Unable to unblock the user.");
        return;
      }
      const updated = result.data?.user;
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id
            ? { ...item, ...(updated ?? {}), banned: updated?.banned ?? false }
            : item,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to unblock the user.",
      );
    } finally {
      setBusyUserId(null);
    }
  }

  if (isPending || !isAdmin) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  const totalPages = Math.ceil(total / USERS_PAGE_SIZE);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">
          Search users, change roles, and block or unblock accounts.
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="search-field">Search by</Label>
          <Select
            items={SEARCH_FIELD_OPTIONS}
            value={fieldInput}
            onValueChange={(value) => {
              if (value === "email" || value === "name") setFieldInput(value);
            }}
          >
            <SelectTrigger id="search-field" className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="email">Email</SelectItem>
              <SelectItem value="name">Name</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="search">Search</Label>
          <Input
            id="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search users"
          />
        </div>

        <Button type="submit" disabled={loading}>
          Search
        </Button>
      </form>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading users...</p>
      ) : users.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No users found</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Try a different search.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {users.map((user) => {
            const isSelf = user.id === session?.user.id;
            const busy = busyUserId === user.id;
            const banned = Boolean(user.banned);
            const role = user.role ?? "user";

            return (
              <Card key={user.id}>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-medium">
                      {user.name}
                      {isSelf ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          (you)
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                    {banned ? (
                      <p className="text-xs text-destructive">
                        Blocked{user.banReason ? `: ${user.banReason}` : ""}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      items={ROLE_OPTIONS}
                      value={role}
                      disabled={isSelf || busy}
                      onValueChange={(value) => {
                        if (
                          (value === "user" ||
                            value === "seller" ||
                            value === "admin") &&
                          value !== role
                        ) {
                          void handleSetRole(user, value);
                        }
                      }}
                    >
                      <SelectTrigger className="w-32" aria-label="Role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {banned ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSelf || busy}
                        onClick={() => void handleUnban(user)}
                      >
                        {busy ? "Working..." : "Unblock"}
                      </Button>
                    ) : (
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={isSelf || busy}
                        onClick={() => void handleBan(user)}
                      >
                        {busy ? "Working..." : "Block"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!loading && !error && total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {page + 1} of {Math.max(totalPages, 1)} ({total} users)
          </p>
          {totalPages > 1 ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 0}
                onClick={() => changePage(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages - 1}
                onClick={() => changePage(page + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
