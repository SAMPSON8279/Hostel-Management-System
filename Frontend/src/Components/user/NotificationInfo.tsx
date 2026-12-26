import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/Components/ui/dropdown-menu";
import {
  Copy,
  MoreVertical,
  Check,
} from "lucide-react";
import { Button } from "@/Components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "../ui/card";
import { Separator } from "../ui/separator";
import P from "../Typography/P";
import { formatDate } from "date-fns";
import { useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  try {
    const raw = localStorage.getItem("user");
    const token = raw ? JSON.parse(raw)?.accessToken : null;
    if (typeof token === "string" && token) {
      headers["x-access-token"] = token;
    }
  } catch {
    // Ignore malformed storage entries.
  }
  return headers;
}

interface NotificationInfoProps {
  id: number;
  title: string;
  createdAt: Date | string;
  isRead: boolean;
  senderName: string;
  content: string;
}

export default function NotificationInfo(props: NotificationInfoProps) {
  const [isRead, setIsRead] = useState<boolean>(props.isRead);
  const [isDeleted, setIsDeleted] = useState<boolean>(false);
  function markNotification(id: number) {
    fetch(`${API_BASE_URL}/notification/markRead`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ id }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to mark notification as read");
        }
        setIsRead(true);
      })
      .catch((err) => console.error(err));
  }
  function deleteNotification(id: number) {
    fetch(`${API_BASE_URL}/notification/delete`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ id }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to delete notification");
        }
        setIsDeleted(true);
      })
      .catch((err) => console.error(err));
  }
  if (isDeleted) return null;
  return (
    <Card className="overflow-hidden mt-60" x-chunk="dashboard-05-chunk-4">
      <CardHeader className="flex flex-row items-start bg-muted/50">
        <div className="grid min-w-0 gap-0.5">
          <CardTitle className="group flex items-center gap-2 break-words text-lg">
            {props.title}
            <Button
              size="icon"
              variant="outline"
              className="h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Copy className="h-3 w-3" />
              <span className="sr-only">Copy Order ID</span>
            </Button>
          </CardTitle>
          <CardDescription>
            Date: {formatDate(new Date(props.createdAt), "LLL dd y")}
          </CardDescription>
        </div>
        <div className="ml-auto flex items-center gap-1">
          {!isRead ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1"
              onClick={() => {
                markNotification(props.id);
              }}
            >
              <Check className="h-3.5 w-3.5" />
              <span className="lg:sr-only xl:not-sr-only xl:whitespace-nowrap">
                Mark as read
              </span>
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="outline" className="h-8 w-8">
                <MoreVertical className="h-3.5 w-3.5" />
                <span className="sr-only">More</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem>Edit</DropdownMenuItem>
              <DropdownMenuItem>Export</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { deleteNotification(props.id); }}>
                Trash
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="p-6 text-sm">
        <div className="grid min-w-0 gap-3">
          <div className="font-semibold">From: {props.senderName}</div>
          <Separator className="my-2" />
          Notification Content
          <P className="whitespace-pre-line break-words">{props.content}</P>
        </div>
        <Separator className="my-4" />
        Thank You
      </CardContent>
      <CardFooter className="flex flex-row items-center border-t bg-muted/50 px-6 py-3">
        <div className="text-xs text-muted-foreground"></div>
      </CardFooter>
    </Card>
  );
}
