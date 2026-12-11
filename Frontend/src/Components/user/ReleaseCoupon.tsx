import H2 from "../Typography/H2";
import MealsCalendar from "./Calendar";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "../ui/card";

export default function ReleaseCoupon() {
  return (
    <div className="flex w-[80%] m-auto mt-10 border-2 p-4 rounded-lg">
      <Card className="ml-12">
        <CardHeader>
          <CardTitle className="pb-2 text-3xl">Release Coupon</CardTitle>
          <CardDescription className="leading-7">
            Releive coupons to save money
          </CardDescription>
        </CardHeader>
        <CardContent className="flex">
          
          <div><MealsCalendar/></div>
          
        </CardContent>
        <CardFooter>
          
        </CardFooter>
      </Card>
      <div className="w-full grid place-content-center"><H2>You have saved Rs. 235</H2></div>
    </div>
  );
}
