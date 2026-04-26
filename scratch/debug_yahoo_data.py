import yfinance as yf
import pandas as pd
import math

def check_data():
    ticker = "GOOGL"
    print(f"Fetching data for {ticker}...")
    stock = yf.Ticker(ticker)
    
    # User's strike is 260, expiry June 2027 (usually 18th or 20th)
    # Let's list expiries
    print("Expiries:", stock.options)
    
    target_expiry = "2027-06-17" # User's expiry
    if target_expiry not in stock.options:
        print(f"Warning: {target_expiry} not found. Trying to find closest.")
        # Just pick the last one
        target_expiry = stock.options[-1]
    
    print(f"Fetching chain for {target_expiry}...")
    chain = stock.option_chain(target_expiry)
    calls = chain.calls
    
    # Find strike 260
    match = calls[calls['strike'] == 260]
    if match.empty:
        print("Strike 260 not found. Closest:")
        calls['diff'] = (calls['strike'] - 260).abs()
        match = calls.sort_values('diff').head(1)
        
    print("\nData for Strike 260 Call:")
    print(match[['strike', 'lastPrice', 'bid', 'ask', 'impliedVolatility', 'openInterest']])
    
    iv = match['impliedVolatility'].iloc[0]
    print(f"\nIV: {iv}")
    
    # Check if IV is NaN
    if math.isnan(iv):
        print("IV is NaN")
    elif iv < 1e-4:
        print("IV is zero or near zero")

if __name__ == "__main__":
    check_data()
