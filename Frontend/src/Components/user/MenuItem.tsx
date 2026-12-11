import List from "../Typography/List";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "../ui/card";
import { Menu } from "@/Types/Menu";

export default function MenuItem({menuItem}:{menuItem: Menu|undefined}) {
  
  return (
    <Card>
      <CardHeader className="bg-black text-white rounded-t-lg">
        <CardTitle className="text-2xl">{menuItem?.time}</CardTitle>
        <CardDescription className="leading-7 text-white">
          {menuItem?.day}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {menuItem ? (
          <List listitems={menuItem.description.split(",")} />
        ) : null}
      </CardContent>
      <CardFooter className="bg-slate-100  rounded-b-lg p-2">
        <p>{menuItem?.mess_type}</p>
      </CardFooter>
    </Card>
  );
}

