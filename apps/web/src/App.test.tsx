import {expect, it} from "vitest";
import {render, screen} from "@testing-library/react";
import App from "./App"

it('shows the welcome text', () => {
    render(<App/>)
    expect(screen.getByText('Get started')).toBeTruthy()
})