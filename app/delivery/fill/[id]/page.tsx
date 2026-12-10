import React from "react";
import DeliveryFillClient from "./DeliveryFillClient";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function DeliveryFillPage({ params }: Props) {
  const { id } = await params;
  return <DeliveryFillClient deliveryId={id} />;
}
